// --- THIẾT LẬP CƠ BẢN ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87CEEB); 
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true });

renderer.setSize(window.innerWidth, window.innerHeight); 

document.body.appendChild(renderer.domElement);

alert('Đã tăng tầm đánh cận chiến (Rìu/Kiếm) lên 2.345 khối.');

// --- CÁC PHẦN TỬ HTML ---
const blocker = document.getElementById('blocker');
const crosshair = document.getElementById('crosshair');
const healthBar = document.getElementById('health-bar');
const healthText = document.getElementById('health-text');

// Đảm bảo ammoText được tạo nếu nó chưa tồn tại
let ammoText = document.getElementById('ammo-text');
if (!ammoText) {
    ammoText = document.createElement('div');
    ammoText.id = 'ammo-text';
    ammoText.style.position = 'absolute';
    ammoText.style.bottom = '10px';
    ammoText.style.right = '10px';
    ammoText.style.color = 'white';
    ammoText.style.fontSize = '24px';
    ammoText.style.textShadow = '2px 2px 4px #000000';
    document.body.appendChild(ammoText);
}


// --- ĐIỀU KHIỂN NGƯỜI THỨ NHẤT (FPS CONTROLS) ---
const controls = new THREE.PointerLockControls(camera, document.body);
document.getElementById('instructions').addEventListener('click', () => controls.lock(), false);
controls.addEventListener('lock', () => { blocker.style.display = 'none'; crosshair.style.opacity = 1; });
controls.addEventListener('unlock', () => { blocker.style.display = 'flex'; crosshair.style.opacity = 0; });

// --- ÁNH SÁNG ---
const ambientLight = new THREE.AmbientLight(0xffffff, 0.7); 
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 1.0); 
directionalLight.position.set(5, 50, 7);
scene.add(directionalLight);

// --- HỆ THỐNG MÁU VÀ CHIẾN ĐẤU ---
const PLAYER_MAX_HEALTH = 100;
let playerHealth = PLAYER_MAX_HEALTH;

const BASE_ATTACK_DAMAGE = PLAYER_MAX_HEALTH * 0.20; 
const SWORD_ATTACK_DAMAGE = PLAYER_MAX_HEALTH * 0.40; 
const GUN_ATTACK_DAMAGE = PLAYER_MAX_HEALTH * 0.05; 
let currentAttackDamage = BASE_ATTACK_DAMAGE; 

// Thông số Golem và NPC
const VILLAGER_ATTACK_DAMAGE = PLAYER_MAX_HEALTH * 0.20; 
const GOLEM_ATTACK_DAMAGE = PLAYER_MAX_HEALTH * 0.50; 
const GOLEM_ATTACK_COOLDOWN = 2000; 
const VILLAGER_ATTACK_RANGE = 2.0; 
const VILLAGER_CHASE_RANGE = 15; 
const NPC_MOVEMENT_SPEED = 2.0; 
const villagerAttackCooldown = 300; 

const GOLEM_MAX_HEALTH = PLAYER_MAX_HEALTH * 10; 
const GOLEM_MOVEMENT_SPEED = NPC_MOVEMENT_SPEED * 2.0; 
const RELOAD_TIME_MS = 5000; 

// THAY ĐỔI THEO YÊU CẦU:
const MELEE_ATTACK_RANGE = 2.345; // Tầm đánh Kiếm/Rìu tăng lên 2.345 khối (MỚI)
const GOLEM_ATTACK_RANGE_CUSTOM = 3.567; // Tầm đánh Golem theo yêu cầu mới


let hasSword = false;
let hasGun = false;

// Hệ thống đạn
const MAX_AMMO = 10;
let currentAmmo = MAX_AMMO;
let isReloading = false;
let reloadStartTime = 0;

// Biến kiểm soát Golem
let isGolemSpawned = false;
let golemMesh = null;

function updateHealthBar() {
    const healthPercentage = Math.max(0, playerHealth / PLAYER_MAX_HEALTH) * 100;
    healthBar.style.width = healthPercentage + '%';
    healthText.textContent = Math.round(healthPercentage) + '%';
    
    if (healthPercentage > 50) {
        healthBar.style.backgroundColor = '#4CAF50';
    } else if (healthPercentage > 20) {
        healthBar.style.backgroundColor = '#FFC107';
    } else {
        healthBar.style.backgroundColor = '#F44336';
    }
}

function updateAmmoDisplay() {
    const displayElement = document.getElementById('ammo-text');
    if (!displayElement) return;

    if (hasGun) {
        if (isReloading) {
            const timeElapsed = performance.now() - reloadStartTime;
            const remaining = Math.ceil((RELOAD_TIME_MS - timeElapsed) / 1000);
            displayElement.textContent = `Nạp đạn... (${remaining}s)`;
            displayElement.style.color = '#FFC107';
        } else {
            displayElement.textContent = `${currentAmmo} / ${MAX_AMMO}`;
            displayElement.style.color = currentAmmo > 2 ? 'white' : '#F44336';
        }
    } else {
        displayElement.textContent = '';
    }
}


// --- VẬT LÝ VÀ BIẾN ĐIỀU KHIỂN ---
const BLOCK_SIZE = 1; 
const JUMP_HEIGHT_BLOCKS = 2; 

const effectiveHeight = JUMP_HEIGHT_BLOCKS * BLOCK_SIZE;
const gravity = 9.8 * 10.0; 
const JUMP_VELOCITY = Math.sqrt(2 * gravity * effectiveHeight);
const jumpPower = JUMP_VELOCITY * 10; 

const speed = 100.0; 

let moveForward = false;
let moveBackward = false;
let moveLeft = false;
let moveRight = false;
let canJump = false;


const velocity = new THREE.Vector3();
const direction = new THREE.Vector3();
let prevTime = performance.now();
const dynamicObjects = []; // Chứa tất cả Sheep, Villager, Golem
const swordItems = []; 
const gunItems = [];
const activeBullets = []; 


// Hàm xử lý sát thương 
function handleDamage(targetMesh, damage, dynamicList) {
    if (targetMesh.userData && targetMesh.userData.health !== undefined) {
        targetMesh.userData.health -= damage;
        
        // Hiệu ứng nhấp nháy đỏ khi trúng đạn
        const flashColor = 0xFF0000;
        const defaultColors = {
            villager: {
                robe: 0x4CAF50, 
                head: 0xFFDBAC
            },
            golem: {
                 body: 0xC0C0C0,
                 head: 0xAAAAAA
            },
            sheep: 0xFFFFFF
        };

        if (targetMesh.userData.type === 'villager') {
             targetMesh.children.forEach(child => child.material.color.set(flashColor));
             setTimeout(() => {
                 targetMesh.children[0].material.color.set(defaultColors.villager.robe);
                 targetMesh.children[1].material.color.set(defaultColors.villager.head);
             }, 100);
             targetMesh.userData.isAggro = true;
             targetMesh.userData.attackPower = VILLAGER_ATTACK_DAMAGE;
        } else if (targetMesh.userData.type === 'sheep') {
             targetMesh.material.color.set(flashColor);
             setTimeout(() => targetMesh.material.color.set(defaultColors.sheep), 100);
        } else if (targetMesh.userData.type === 'golem') {
            targetMesh.children.forEach(child => child.material.color.set(flashColor));
            setTimeout(() => {
                targetMesh.children.forEach(child => {
                     if (child.name === 'golem_body') child.material.color.set(defaultColors.golem.body);
                     if (child.name === 'golem_head') child.material.color.set(defaultColors.golem.head);
                });
            }, 100);
        }

        if (targetMesh.userData.health <= 0) {
            scene.remove(targetMesh);
            const index = dynamicList.indexOf(targetMesh);
            if (index > -1) {
                dynamicList.splice(index, 1);
            }
        }
    }
}


// --- XỬ LÝ NHẤN PHÍM ---
const onKeyDown = function (event) {
    switch (event.code) {
        case 'KeyW': moveForward = true; break;
        case 'KeyA': moveLeft = true; break;
        case 'KeyS': moveBackward = true; break;
        case 'KeyD': moveRight = true; break;
        case 'Space': 
            if (canJump === true) velocity.y += jumpPower;
            canJump = false;
            break;
        case 'KeyE': 
            if (controls.isLocked === true) {
                if (!hasSword) tryPickupSword();
                if (!hasGun) tryPickupGun();
            }
            break;
        case 'KeyR': // Nạp đạn bằng phím R
            if (controls.isLocked === true && hasGun && currentAmmo < MAX_AMMO && !isReloading) {
                startReload();
            }
            break;
    }
};

const onKeyUp = function (event) {
    switch (event.code) {
        case 'KeyW': moveForward = false; break;
        case 'KeyA': moveLeft = false; break;
        case 'KeyS': moveBackward = false; break;
        case 'KeyD': moveRight = false; break;
    }
};

document.addEventListener('keydown', onKeyDown);
document.addEventListener('keyup', onKeyUp);


// --- TẠO CÁC LOẠI KHỐI VÀ VẬT LIỆU ---
const objects = []; 
const boxGeometry = new THREE.BoxGeometry(BLOCK_SIZE, BLOCK_SIZE, BLOCK_SIZE);

const materials = {
    grass: new THREE.MeshLambertMaterial({ color: 0x4CAF50 }), 
    dirt: new THREE.MeshLambertMaterial({ color: 0x795548 }), 
    wood: new THREE.MeshLambertMaterial({ color: 0x8B4513 }),  
    leaf: new THREE.MeshLambertMaterial({ color: 0x00FF00, transparent: true, opacity: 0.8 }), 
    stone: new THREE.MeshLambertMaterial({ color: 0x9E9E9E }), 
};

const villagerMaterials = {
    skin: new THREE.MeshLambertMaterial({ color: 0xFFDBAC }),
    robe: new THREE.MeshLambertMaterial({ color: 0x4CAF50 }),
    head: new THREE.MeshLambertMaterial({ color: 0xFFDBAC })
};

const worldSize = 100; 

function createTree(x, z) {
    for (let h = 0; h < 3; h++) {
        const trunk = new THREE.Mesh(boxGeometry, materials.wood);
        trunk.position.set(x, h + 1, z);
        scene.add(trunk);
        objects.push(trunk);
    }
    for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
            for (let k = 3; k < 5; k++) {
                if (k === 3 && (Math.abs(i) + Math.abs(j) > 1)) continue; 
                const leaf = new THREE.Mesh(boxGeometry, materials.leaf);
                leaf.position.set(x + i, k, z + j);
                scene.add(leaf);
                objects.push(leaf);
            }
        }
    }
}

for (let x = 0; x < worldSize; x++) {
    for (let z = 0; z < worldSize; z++) {
        const grassCube = new THREE.Mesh(boxGeometry, materials.grass);
        grassCube.position.set(x - worldSize / 2 + 0.5, 0, z - worldSize / 2 + 0.5);
        scene.add(grassCube);
        objects.push(grassCube);

        const dirtCube = new THREE.Mesh(boxGeometry, materials.dirt);
        dirtCube.position.set(x - worldSize / 2 + 0.5, -1, z - worldSize / 2 + 0.5);
        scene.add(dirtCube);
        objects.push(dirtCube);
        
        if (Math.random() < 0.005) { 
            createTree(x - worldSize / 2 + 0.5, z - worldSize / 2 + 0.5);
        }
    }
}


// --- TẠO VẬT PHẨM (KIẾM VÀ SÚNG) ---

function createIronSwordItem(x, z) {
    const group = new THREE.Group();
    
    const bladeGeo = new THREE.BoxGeometry(0.1, 1.0, 0.05);
    const bladeMat = new THREE.MeshLambertMaterial({ color: 0xBBBBBB }); 
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.set(0, 0.5, 0);
    group.add(blade);

    const guardGeo = new THREE.BoxGeometry(0.3, 0.1, 0.05);
    const guardMat = new THREE.MeshLambertMaterial({ color: 0x8D6E63 }); 
    const guard = new THREE.Mesh(guardGeo, guardMat);
    guard.position.set(0, -0.05, 0);
    group.add(guard);

    const handleGeo = new THREE.BoxGeometry(0.1, 0.2, 0.05);
    const handleMat = new THREE.MeshLambertMaterial({ color: 0x5D4037 }); 
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.position.set(0, -0.2, 0);
    group.add(handle);

    group.rotation.x = Math.PI / 2; 
    group.position.set(x, 0.5, z); 
    scene.add(group);
    swordItems.push(group);
}

function createGunItem(x, z) {
    const group = new THREE.Group();
    
    // Nòng súng (Barrel)
    const barrelGeo = new THREE.BoxGeometry(0.1, 0.8, 0.1);
    const barrelMat = new THREE.MeshLambertMaterial({ color: 0x333333 });
    const barrel = new THREE.Mesh(barrelGeo, barrelMat);
    barrel.position.set(0, 0.4, 0);
    group.add(barrel);
    
    // Thân súng (Body)
    const bodyGeo = new THREE.BoxGeometry(0.3, 0.2, 0.1);
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x555555 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.set(0, 0.05, 0);
    group.add(body);

    // Báng súng (Handle)
    const handleGeo = new THREE.BoxGeometry(0.1, 0.3, 0.1);
    const handleMat = new THREE.MeshLambertMaterial({ color: 0x654321 });
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.position.set(0.1, -0.2, 0);
    group.add(handle);


    group.rotation.x = Math.PI / 2; 
    group.position.set(x, 0.5, z); 
    scene.add(group);
    gunItems.push(group);
}

function spawnGunItems() {
     // TẠO SÚNG
    for (let i = 0; i < 3; i++) {
        let x = Math.random() * worldSize - worldSize / 2;
        let z = Math.random() * worldSize - worldSize / 2;
        createGunItem(x, z);
    }
    console.log("Đã rải súng xuống bản đồ!");
}


for (let i = 0; i < 3; i++) {
    let x = Math.random() * worldSize - worldSize / 2;
    let z = Math.random() * worldSize - worldSize / 2;
    createIronSwordItem(x, z);
}


// --- TẠO SINH VẬT (SHEEP, VILLAGER VÀ GOLEM) ---
const sheepList = [];
const villagerList = []; 

function createSheep(x, z) {
    const sheepGeometry = new THREE.BoxGeometry(0.8, 0.6, 0.8);
    const sheepMaterial = new THREE.MeshLambertMaterial({ color: 0xFFFFFF });
    const sheep = new THREE.Mesh(sheepGeometry, sheepMaterial);
    sheep.position.set(x, 0.5, z);
    scene.add(sheep);
    
    sheep.userData = { 
        health: 50, maxHealth: 50, type: 'sheep', isNPC: true,
        moveTarget: new THREE.Vector3(x, 0.5, z),
        moveTimer: Math.random() * 5 + 2 
    };
    sheepList.push(sheep);
    dynamicObjects.push(sheep);
}

function createVillager(x, z) {
    const group = new THREE.Group();
    const bodyGeo = new THREE.BoxGeometry(1, 1.5, 0.8);
    const body = new THREE.Mesh(bodyGeo, villagerMaterials.robe);
    body.position.set(0, 0.75, 0);
    group.add(body);

    const headGeo = new THREE.BoxGeometry(1, 1, 1);
    const head = new THREE.Mesh(headGeo, villagerMaterials.head);
    head.position.set(0, 2.0, 0);
    group.add(head);

    group.position.set(x, 0, z);
    scene.add(group);
    
    group.userData = { 
        health: 100, maxHealth: 100, type: 'villager', 
        attackPower: VILLAGER_ATTACK_DAMAGE, 
        isAggro: false, 
        moveTarget: new THREE.Vector3(x, 0, z),
        lastAttackTime: 0 
    };
    
    villagerList.push(group); 
    dynamicObjects.push(group); 
}

function createIronGolem(x, z) {
    const scale = 2.0; 
    const golemGroup = new THREE.Group();
    
    // Thân (Body)
    const bodyGeo = new THREE.BoxGeometry(1.5 * scale, 3 * scale, 1 * scale);
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0xC0C0C0 }); 
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.name = 'golem_body';
    body.position.set(0, 1.5 * scale, 0);
    golemGroup.add(body);
    
    // Đầu (Head - khối nhỏ hơn ở trên)
    const headGeo = new THREE.BoxGeometry(1 * scale, 1 * scale, 1 * scale);
    const headMat = new THREE.MeshLambertMaterial({ color: 0xAAAAAA });
    const head = new THREE.Mesh(headGeo, headMat);
    head.name = 'golem_head';
    head.position.set(0, 3.5 * scale, 0);
    golemGroup.add(head);

    // Vị trí đặt Golem trên mặt đất
    golemGroup.position.set(x, 0, z); 
    scene.add(golemGroup);
    
    golemGroup.userData = { 
        health: GOLEM_MAX_HEALTH, 
        maxHealth: GOLEM_MAX_HEALTH, 
        type: 'golem', 
        attackPower: GOLEM_ATTACK_DAMAGE, 
        isNPC: true,
        isAggro: true, 
        lastAttackTime: 0
    };
    
    golemMesh = golemGroup;
    dynamicObjects.push(golemGroup);
    console.log("Iron Golem đã được tạo.");
}


for (let i = 0; i < 3; i++) {
    let x = Math.random() * worldSize - worldSize / 2;
    let z = Math.random() * worldSize - worldSize / 2;
    createSheep(x, z);

    x = Math.random() * worldSize - worldSize / 2;
    z = Math.random() * worldSize - worldSize / 2;
    createVillager(x, z);
}

// --- VŨ KHÍ CỦA NGƯỜI CHƠI (AXE) ---
const axeGeometry = new THREE.BoxGeometry(0.1, 0.5, 0.1);
const axeMaterial = new THREE.MeshLambertMaterial({ color: 0xA0522D });
const axe = new THREE.Mesh(axeGeometry, axeMaterial);
axe.name = "PlayerAxe";
axe.position.set(0.5, -0.4, -0.8);
camera.add(axe);
scene.add(camera);


// --- LOGIC NHẶT VŨ KHÍ ---
function removeHandheldWeapon() {
    const oldAxe = camera.getObjectByName("PlayerAxe");
    const oldSword = camera.getObjectByName("PlayerSword");
    const oldGun = camera.getObjectByName("PlayerGun");
    if (oldAxe) camera.remove(oldAxe);
    if (oldSword) camera.remove(oldSword);
    if (oldGun) camera.remove(oldGun);
}

function tryPickupSword() {
    const pickupRange = 2.0; 
    const playerPos = controls.getObject().position;

    for (let i = 0; i < swordItems.length; i++) {
        const sword = swordItems[i];
        const dx = playerPos.x - sword.position.x;
        const dz = playerPos.z - sword.position.z;
        const distanceXZ = Math.sqrt(dx * dx + dz * dz);

        if (distanceXZ < pickupRange) {
            hasSword = true;
            hasGun = false; 
            currentAttackDamage = SWORD_ATTACK_DAMAGE;
            
            removeHandheldWeapon(); 
            
            const swordInHand = createSwordMesh();
            swordInHand.name = "PlayerSword";
            swordInHand.position.set(0.7, -0.4, -0.8); 
            swordInHand.rotation.z = Math.PI / 4; 
            camera.add(swordInHand);

            scene.remove(sword);
            swordItems.splice(i, 1);
            updateAmmoDisplay();
            return;
        }
    }
}

function tryPickupGun() {
    const pickupRange = 2.0; 
    const playerPos = controls.getObject().position;

    for (let i = 0; i < gunItems.length; i++) {
        const gun = gunItems[i];
        const dx = playerPos.x - gun.position.x;
        const dz = playerPos.z - gun.position.z;
        const distanceXZ = Math.sqrt(dx * dx + dz * dz);

        if (distanceXZ < pickupRange) {
            hasGun = true;
            hasSword = false;
            currentAttackDamage = GUN_ATTACK_DAMAGE;
            currentAmmo = MAX_AMMO; 
            isReloading = false;

            removeHandheldWeapon(); 

            const gunInHand = createGunMesh();
            gunInHand.name = "PlayerGun";
            gunInHand.position.set(0.5, -0.2, -0.8); 
            camera.add(gunInHand);

            scene.remove(gun);
            gunItems.splice(i, 1);
            updateAmmoDisplay();
            return;
        }
    }
}

function createSwordMesh() {
    const group = new THREE.Group();
    const bladeGeo = new THREE.BoxGeometry(0.1, 1.0, 0.05);
    const bladeMat = new THREE.MeshLambertMaterial({ color: 0xBBBBBB }); 
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.set(0, 0.5, 0);
    group.add(blade);

    const guardGeo = new THREE.BoxGeometry(0.3, 0.1, 0.05);
    const guardMat = new THREE.MeshLambertMaterial({ color: 0x8D6E63 }); 
    const guard = new THREE.Mesh(guardGeo, guardMat);
    guard.position.set(0, 0, 0);
    group.add(guard);

    const handleGeo = new THREE.BoxGeometry(0.1, 0.2, 0.05);
    const handleMat = new THREE.MeshLambertMaterial({ color: 0x5D4037 }); 
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.position.set(0, -0.2, 0);
    group.add(handle);

    return group;
}

function createGunMesh() {
    const group = new THREE.Group();
    
    const barrelGeo = new THREE.BoxGeometry(0.1, 0.8, 0.1);
    const barrelMat = new THREE.MeshLambertMaterial({ color: 0x333333 });
    const barrel = new THREE.Mesh(barrelGeo, barrelMat);
    barrel.position.set(0, 0.4, 0);
    group.add(barrel);
    
    const bodyGeo = new THREE.BoxGeometry(0.3, 0.2, 0.1);
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x555555 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.set(0, 0.05, 0);
    group.add(body);

    const handleGeo = new THREE.BoxGeometry(0.1, 0.3, 0.1);
    const handleMat = new THREE.MeshLambertMaterial({ color: 0x654321 });
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.position.set(0.1, -0.2, 0);
    group.add(handle);

    group.rotation.y = -Math.PI / 2; // Xoay súng nằm ngang
    group.rotation.z = Math.PI / 2;
    return group;
}

function startReload() {
    isReloading = true;
    reloadStartTime = performance.now();
    updateAmmoDisplay();

    setTimeout(() => {
        currentAmmo = MAX_AMMO;
        isReloading = false;
        updateAmmoDisplay();
    }, RELOAD_TIME_MS); 
}


// --- LOGIC ĐẠN BAY ---
const BULLET_SPEED = 200; // Tốc độ đạn (khối/giây)
const BULLET_LIFETIME_MS = 550; // Tầm 101 khối

function createBullet(startPos, direction) {
    const bulletGeo = new THREE.SphereGeometry(0.05, 8, 8);
    const bulletMat = new THREE.MeshBasicMaterial({ color: 0xFFFF00 });
    const bullet = new THREE.Mesh(bulletGeo, bulletMat);

    bullet.position.copy(startPos);
    bullet.userData = { 
        velocity: direction.multiplyScalar(BULLET_SPEED),
        spawnTime: performance.now(),
        lifeTime: BULLET_LIFETIME_MS
    };
    
    scene.add(bullet);
    activeBullets.push(bullet);
}

// --- LOGIC TƯƠNG TÁC (ĐẶT VÀ ĐẬP/BẮN KHỐI) ---
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const activeMaterial = new THREE.MeshLambertMaterial({ color: 0xAAAAAA }); 

document.addEventListener('mousedown', onDocumentMouseDown, false);

let lastShootTime = 0;
const shootCooldown = 150; 
let lastMeleeTime = 0;
const meleeCooldown = 500; 

function onDocumentMouseDown(event) {
    if (controls.isLocked === true) {
        pointer.set(0, 0);
        raycaster.setFromCamera(pointer, camera);
        
        const intersectsBlocks = raycaster.intersectObjects(objects, false);
        const intersectsTargets = raycaster.intersectObjects(dynamicObjects, true); 

        if (event.button === 0) { // Nhấp chuột trái (Tấn công/Bắn)
            
            // Xử lý bắn súng
            if (hasGun) {
                const currentTime = performance.now();
                if (currentTime - lastShootTime < shootCooldown) return;
                lastShootTime = currentTime;

                if (isReloading) {
                    console.log("Đang nạp đạn...");
                    return;
                }
                if (currentAmmo <= 0) {
                    console.log("Hết đạn. Bắt đầu nạp lại.");
                    startReload();
                    return;
                }

                currentAmmo--;
                updateAmmoDisplay();
                
                if (currentAmmo === 0) {
                    startReload();
                }
                
                // Tạo và bắn viên đạn vật lý
                const playerPos = camera.getWorldPosition(new THREE.Vector3());
                const shootDirection = camera.getWorldDirection(new THREE.Vector3());
                createBullet(playerPos, shootDirection);
                
                return; // Ngăn tấn công cận chiến nếu đang dùng súng
            }


            // Xử lý cận chiến (Rìu/Kiếm)
            const currentTime = performance.now();
            if (currentTime - lastMeleeTime < meleeCooldown) return;
            lastMeleeTime = currentTime;
            
            if (intersectsTargets.length > 0) {
                const hit = intersectsTargets[0];
                const distanceToHit = hit.distance;

                if (distanceToHit > MELEE_ATTACK_RANGE) { // KIỂM TRA TẦM ĐÁNH CẬN CHIẾN (2.345 khối)
                    // console.log(`Mục tiêu quá xa (${distanceToHit.toFixed(2)} > ${MELEE_ATTACK_RANGE})`);
                    return;
                }

                const hitObject = hit.object;
                
                let target = null;
                let current = hitObject;
                
                while (current) {
                    if (current.userData && current.userData.health !== undefined) {
                        target = current;
                        break;
                    }
                    current = current.parent;
                }
                
                if (target) {
                    handleDamage(target, currentAttackDamage, dynamicObjects);
                } else {
                    console.log("Mục tiêu không phải NPC hợp lệ.");
                }
                
            } else if (intersectsBlocks.length > 0) {
                scene.remove(intersectsBlocks[0].object);
                objects.splice(objects.indexOf(intersectsBlocks[0].object), 1);
            }
        } else if (event.button === 2) { // Nhấp chuột phải (Đặt khối)
            if (intersectsBlocks.length > 0) {
                const intersect = intersectsBlocks[0];
                const newBlockPos = intersect.point.clone().add(intersect.face.normal);
                const newX = Math.round(newBlockPos.x - 0.5) + 0.5;
                const newY = Math.round(newBlockPos.y - 0.5) + 0.5;
                const newZ = Math.round(newBlockPos.z - 0.5) + 0.5;

                const newBlock = new THREE.Mesh(boxGeometry, activeMaterial);
                newBlock.position.set(newX, newY, newZ);
                scene.add(newBlock);
                objects.push(newBlock);
            }
        }
    }
}

// VỊ TRÍ CAMERA BAN ĐẦU
camera.position.set(0, 5, 5); 
scene.add(controls.getObject()); 


// VÒNG LẶP RENDER (ANIMATION LOOP)
function animate() {
    requestAnimationFrame(animate);

    const time = performance.now();
    const delta = (time - prevTime) / 1000;
    
    if (controls.isLocked === true) {

        // --- 1. Xử lý Vật lý và Di chuyển của Người chơi ---
        velocity.y -= gravity * delta; 
        velocity.x -= velocity.x * 10.0 * delta;
        velocity.z -= velocity.z * 10.0 * delta;

        direction.z = Number(moveForward) - Number(moveBackward);
        direction.x = Number(moveRight) - Number(moveLeft);
        direction.normalize(); 

        if (moveForward || moveBackward) velocity.z -= direction.z * speed * delta;
        if (moveLeft || moveRight) velocity.x -= direction.x * speed * delta;

        controls.moveRight(- velocity.x * delta);
        controls.moveForward(- velocity.z * delta);
        controls.getObject().position.y += velocity.y * delta;
        
        if (controls.getObject().position.y < 2) { 
            velocity.y = 0; 
            controls.getObject().position.y = 2; 
            canJump = true; 
        }

        const playerPos = controls.getObject().position;

        // --- 2. Xử lý Đạn Bay và Va chạm ---
        for (let i = activeBullets.length - 1; i >= 0; i--) {
            const bullet = activeBullets[i];
            const bulletUserData = bullet.userData;
            
            // Di chuyển đạn
            bullet.position.addScaledVector(bulletUserData.velocity, delta);

            // Kiểm tra va chạm với NPC (mục tiêu)
            const bulletRaycaster = new THREE.Raycaster(bullet.position, bulletUserData.velocity.clone().normalize());
            const collisionTargets = bulletRaycaster.intersectObjects(dynamicObjects, true);

            let hit = false;
            if (collisionTargets.length > 0) {
                const hitObject = collisionTargets[0].object;
                
                let target = null;
                let current = hitObject;
                
                while (current) {
                    if (current.userData && current.userData.health !== undefined) {
                        target = current;
                        break;
                    }
                    current = current.parent;
                }

                if (target) {
                    handleDamage(target, GUN_ATTACK_DAMAGE, dynamicObjects);
                    hit = true;
                }
            }
            
            // Kiểm tra va chạm với môi trường (khối)
            const collisionBlocks = bulletRaycaster.intersectObjects(objects, false);
            if (collisionBlocks.length > 0 && collisionBlocks[0].distance < BLOCK_SIZE) {
                hit = true;
            }

            // Xóa đạn nếu trúng đích hoặc hết thời gian
            if (hit || (time - bulletUserData.spawnTime > bulletUserData.lifeTime)) {
                scene.remove(bullet);
                activeBullets.splice(i, 1);
            }
        }
        
        // --- 3. Kích hoạt Golem và Súng nếu hết dân làng ---
        
        // Đếm số lượng Dân làng còn lại trong danh sách dynamicObjects
        const remainingVillagers = dynamicObjects.filter(obj => obj.userData.type === 'villager').length;
        
        if (remainingVillagers === 0 && !isGolemSpawned) {
            isGolemSpawned = true;
            
            // Spawn Golem (Cách người chơi 10 khối)
            const spawnX = playerPos.x + 10;
            const spawnZ = playerPos.z + 10;
            createIronGolem(spawnX, spawnZ);
            console.log("BOSS IRON GOLEM ĐÃ XUẤT HIỆN!");
            
            // Spawn Súng
            spawnGunItems();
        }


        // --- 4. Xử lý AI của Cừu ---
        const currentSheepList = dynamicObjects.filter(obj => obj.userData.type === 'sheep');
        currentSheepList.forEach(sheep => {
            const userData = sheep.userData;
            userData.moveTimer -= delta;

            if (userData.moveTimer <= 0) {
                // Chọn mục tiêu di chuyển mới (đi lang thang)
                const randomAngle = Math.random() * Math.PI * 2;
                const distance = Math.random() * 5 + 3; // Đi 3-8 khối
                userData.moveTarget.set(
                    sheep.position.x + Math.cos(randomAngle) * distance,
                    0.5, // Giữ trên mặt đất
                    sheep.position.z + Math.sin(randomAngle) * distance
                );
                userData.moveTimer = Math.random() * 5 + 5; // Đợi 5-10 giây cho lần di chuyển tiếp theo
            }

            // Di chuyển về phía mục tiêu
            const moveDirection = userData.moveTarget.clone().sub(sheep.position);
            moveDirection.y = 0; // Chỉ di chuyển trên mặt phẳng XZ
            
            const dist = moveDirection.length();
            if (dist > 0.1) {
                moveDirection.normalize();
                sheep.position.addScaledVector(moveDirection, NPC_MOVEMENT_SPEED * delta * 0.5); // Cừu đi chậm hơn
                sheep.rotation.y = Math.atan2(moveDirection.x, moveDirection.z);
            }
        });


        // --- 5. Xử lý AI của NPC Hùng hãn (Villager & Golem) ---
        const hostileNPCs = dynamicObjects.filter(obj => obj.userData.type === 'villager' || obj.userData.type === 'golem');
        const currentTime = performance.now();

        hostileNPCs.forEach(npc => {
            const userData = npc.userData;
            const distanceToPlayer = npc.position.distanceTo(playerPos);
            
            // Dân làng chỉ trở nên hung hãn khi bị đánh (isAggro = true) hoặc người chơi ở quá gần
            const isVillager = userData.type === 'villager';
            const isGolem = userData.type === 'golem';
            
            if (isVillager && distanceToPlayer <= VILLAGER_CHASE_RANGE) {
                userData.isAggro = true;
            }

            if (userData.isAggro) {
                // Di chuyển về phía người chơi (Chase)
                const chaseDirection = playerPos.clone().sub(npc.position);
                chaseDirection.y = 0; 
                
                const speed = isGolem ? GOLEM_MOVEMENT_SPEED : NPC_MOVEMENT_SPEED;
                
                if (distanceToPlayer > (isVillager ? VILLAGER_ATTACK_RANGE : BLOCK_SIZE * 2)) {
                    chaseDirection.normalize();
                    npc.position.addScaledVector(chaseDirection, speed * delta);
                }

                // Xoay để đối mặt với người chơi
                npc.rotation.y = Math.atan2(chaseDirection.x, chaseDirection.z);
                
                // Tấn công người chơi (Attack)
                // Đã chỉnh tầm đánh Golem thành 3.567
                const attackRange = isVillager ? VILLAGER_ATTACK_RANGE : GOLEM_ATTACK_RANGE_CUSTOM; 
                const attackCooldown = isGolem ? GOLEM_ATTACK_COOLDOWN : villagerAttackCooldown;

                if (distanceToPlayer < attackRange && (currentTime - userData.lastAttackTime > attackCooldown)) {
                    playerHealth -= userData.attackPower;
                    updateHealthBar(); 
                    userData.lastAttackTime = currentTime;
                    console.log(`${userData.type} gây ${userData.attackPower} sát thương! Máu: ${playerHealth}`);
                    
                    // Kiểm tra xem người chơi đã chết chưa
                    if (playerHealth <= 0) {
                        alert("Bạn đã bị tiêu diệt!");
                        controls.unlock();
                    }
                }
            }
        });
        
        // --- 6. Cập nhật hiển thị ---
        updateAmmoDisplay();
    }
    
    prevTime = time;
    renderer.render(scene, camera);
}

// Gọi vòng lặp animation lần đầu
animate();

// Cập nhật kích thước renderer khi cửa sổ thay đổi
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}, false);

// Khởi tạo thanh máu lần đầu
updateHealthBar();