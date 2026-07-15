/*
COMMENTARY

For this project I made a top-down bumper car arena in p5.js, with Matter.js
handling the physics. Gravity is turned off so the cars skate around like
they're on ice. The walls and cars are just rectangle bodies — I set
restitution and friction so they bounce off each other in a way that feels
right. Steering works by changing angular velocity, and I use applyForce to
drive forward or reverse. There's also a speed limit so the cars don't keep
accelerating forever.

I set up three car types in the constructor: player, standard, and slow.
The player car has its own engine power and top speed, plus slightly
different density and friction so it handles a bit differently from the
others. Standard opponents are quicker and bounce more. Slow ones are denser
and capped at a lower speed, so when you hit them they feel heavier.

There are three modes:

Mode 1 puts four stationary opponent cars in the Start Zone. They're just
static targets you can bash into.

Mode 2 spawns four moving opponents at random spots (I check they don't
overlap). Each one just drives in a straight line.

Mode 3 is the weaving AI. Instead of calculating a sine wave every frame,
I fill an array of steering offsets once at the start (fillTrajectory).
Then each frame the AI just grabs the next value from that array and adds
it to its heading. Collisions can still knock them off course, which keeps
things from looking too scripted.

For visuals I've got tire trails, pulses when you hit a wall, and flashes
when cars collide. Those are stored in arrays and I loop through them
backwards to remove ones whose alpha has faded out. I also added a damage
system — each hit slows the car down a bit (engine power and max speed
drop), and you get a health bar plus a dark overlay on the chassis as
damage builds up.
*/
// Matter.js aliases
const Engine = Matter.Engine;
const World = Matter.World;
const Bodies = Matter.Bodies;
const Events = Matter.Events;

// GAME CONFIGURATION (NAMED CONSTANTS)
const CANVAS_WIDTH = 1500;
const CANVAS_HEIGHT = 960;
const CAR_WIDTH = 60;
const CAR_HEIGHT = 90;
const STEER_SPEED = 0.04;
const DAMAGE_PER_HIT = 8;
const DAMAGE_MAX_CAP = 100;
const MAX_TRAIL_LENGTH = 40;
const BASIC_AI_SPEED_FACTOR = 0.3;
const ADV_AI_SPEED_FACTOR = 0.28;
const AI_WOBBLE_SPEED = 0.04;
const AI_WOBBLE_AMOUNT = 0.025;
const TRAJECTORY_BUFFER_SIZE = 600;
const SPAWN_CLEAR_DISTANCE = 90;
const GENERAL_CLEAR_DISTANCE = 120;
const RANDOM_SPAWN_ATTEMPTS = 100;
let engine;
let world;
let playerCar;
let opponentCars = [];
let carNumbers = 4;
let currentMode = 1;
let spawnArmed = false;
let arena = {
  x: 50,
  y: 107,
  w: 1400,
  h: 700,
  wallThickness: 30,
  startZoneW: 220
};
let walls = [];
let barrierPulses = [];
let impactFlashes = [];
let canvas;
function setup() {
  //createCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);
  let canvas = createCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);
  canvas.style("margin-top", "50px");
  engine = Engine.create();
  world = engine.world;
  world.gravity.y = 0;
  // Arena walls
  walls.push(Bodies.rectangle(
    arena.x + arena.w / 2,
    arena.y + arena.wallThickness / 2,
    arena.w,
    arena.wallThickness,
    { isStatic: true, restitution: 0.9, friction: 0.1 }
  ));
  walls.push(Bodies.rectangle(
    arena.x + arena.w / 2,
    arena.y + arena.h - arena.wallThickness / 2,
    arena.w,
    arena.wallThickness,
    { isStatic: true, restitution: 0.9, friction: 0.1 }
  ));
  walls.push(Bodies.rectangle(
    arena.x + arena.wallThickness / 2,
    arena.y + arena.h / 2,
    arena.wallThickness,
    arena.h,
    { isStatic: true, restitution: 0.9, friction: 0.1 }
  ));
  walls.push(Bodies.rectangle(
    arena.x + arena.w - arena.wallThickness / 2,
    arena.y + arena.h / 2,
    arena.wallThickness,
    arena.h,
    { isStatic: true, restitution: 0.9, friction: 0.1 }
  ));
  walls.push(Bodies.rectangle(arena.x, arena.y + arena.h / 2,
    arena.wallThickness, arena.h, { isStatic: true, restitution: 0.9,
    friction: 0.1 }));
  walls.push(Bodies.rectangle(arena.x + arena.w, arena.y + arena.h /
    2, arena.wallThickness, arena.h, { isStatic: true, restitution: 0.9,
    friction: 0.1 }));
  // Listen for collisions
  Events.on(engine, "collisionStart", function (event) {
    let pairs = event.pairs;
    for (let pair of pairs) {
      handleCollision(pair.bodyA, pair.bodyB);
    }
  });
  World.add(world, walls);
}
function draw() {
  background(245);
  Engine.update(engine);
  drawArena();
  drawWalls();
  drawArenaText();
  // Player
  if (playerCar) {
    playerCar.control();
    playerCar.limitSpeed();
    playerCar.updateTrail();
    playerCar.drawTrail();
    playerCar.draw();
  }
  // Opponent cars
  for (let i = 0; i < opponentCars.length; i++) {
    let car = opponentCars[i];
    car.updateAI(currentMode);
    car.updateTrail();
    car.drawTrail();
    car.draw();
  }
  // Effects
  updateBarrierPulses();
  drawBarrierPulses();
  updateImpactFlashes();
  drawImpactFlashes();
  // Spawn hint (instead of console.log)
  if (spawnArmed) {
    fill(255, 100, 0);
    noStroke();
    textSize(16);
    textAlign(LEFT, TOP);
    text("SPAWN ARMED: Click inside Start Zone to place car",
      arena.x, arena.y - 25);
  }
}
function drawArena() {
  fill(250);
  noStroke();
  rect(arena.x, arena.y, arena.w, arena.h);
  fill(160, 220, 235);
  stroke(30);
  strokeWeight(2);
  rect(arena.x, arena.y, arena.startZoneW, arena.h);
  push();
  translate(arena.x + arena.startZoneW / 2, arena.y + arena.h / 2);
  rotate(-HALF_PI);
  fill(30);
  noStroke();
  textAlign(CENTER, CENTER);
  textSize(34);
  textStyle(BOLD);
  text("START ZONE", 0, 0);
  pop();
}
function drawArenaText() {
  // Mode box (top right)
  push();
  let boxW = 170;
  let boxH = 115;
  let boxX = arena.x + arena.w - boxW - 50;
  let boxY = arena.y + 55;
  fill(30, 30, 30, 220);
  noStroke();
  rect(boxX, boxY, boxW, boxH, 8);
  fill(255, 230, 0);
  textStyle(BOLD);
  textSize(22);
  textAlign(LEFT, TOP);
  text("MODE: " + currentMode, boxX + 15, boxY + 12);
  fill(255);
  textSize(15);
  text("1 = STATIONARY", boxX + 15, boxY + 45);
  text("2 = STRAIGHT", boxX + 15, boxY + 68);
  text("3 = WEAVE (AI)", boxX + 15, boxY + 91);
  pop();
  // Centre instructions
  push();
  let centerX = arena.x + arena.startZoneW + (arena.w -
    arena.startZoneW) / 2;
  let centerY = arena.y + arena.h / 2;
  fill(0);
  noStroke();
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(24);
  text("PRESS I TO SPAWN YOUR CAR", centerX, centerY - 18);
  text("PRESS 1, 2 OR 3 TO SELECT MODE", centerX, centerY + 18);
  pop();
  // Controls bar at the bottom
  push();
  let barX = arena.x + 50;
  let barY = arena.y + arena.h + 45;
  let barW = arena.w - 100;
  let barH = 45;
  fill(30, 30, 30, 230);
  noStroke();
  rect(barX, barY, barW, barH, 8);
  textAlign(LEFT, CENTER);
  textStyle(BOLD);
  textSize(16);
  let x = barX + 20;
  let y = barY + barH / 2;
  fill(255, 230, 0);
  text("CONTROLS:", x, y);
  fill(255);
  text("ARROWS TO DRIVE", x + 95, y);
  text("I = SPAWN CAR (START ZONE)", x + 330, y);
  text("1 = MODE 1", x + 650, y);
  text("2 = MODE 2", x + 820, y);
  text("3 = MODE 3", x + 990, y);
  pop();
}
function drawWalls() {
  fill(60);
  noStroke();
  for (let wall of walls) {
    drawBody(wall);
  }
}
function drawBody(body) {
  beginShape();
  for (let i = 0; i < body.vertices.length; i++) {
    vertex(body.vertices[i].x, body.vertices[i].y);
  }
  endShape(CLOSE);
}
// CAR CLASS
class Car {
  constructor(x, y, type) {
    this.type = type;
    // Different stats depending on car type
    if (type === "player") {
      this.baseEnginePower = 0.0009;
      this.baseMaxSpeed = 8.5;
      this.density = 0.0022;
      this.restitution = 0.75;
      this.friction = 0.04;
      this.frictionAir = 0.035;
      this.colour = color(0, 120, 255); // Blue
    } else if (type === "slow") {
      this.baseEnginePower = 0.00045;
      this.baseMaxSpeed = 4;
      this.density = 0.004;
      this.restitution = 0.8;
      this.friction = 0.05;
      this.frictionAir = 0.03;
      this.colour = color(120, 80, 180); // Purple
    } else { // "standard"
      this.baseEnginePower = 0.0008;
      this.baseMaxSpeed = 8;
      this.density = 0.002;
      this.restitution = 0.85;
      this.friction = 0.06;
      this.frictionAir = 0.025;
      this.colour = color(220, 60, 60); // Red
    }
    // These get lowered when the car takes damage
    this.enginePower = this.baseEnginePower;
    this.maxSpeed = this.baseMaxSpeed;
    this.body = Bodies.rectangle(x, y, CAR_WIDTH, CAR_HEIGHT, {
      restitution: this.restitution,
      friction: this.friction,
      frictionAir: this.frictionAir,
      density: this.density
    });
    this.isOpponent = false;
    this.heading = 0;
    this.lastCollisionTime = 0;
    this.collisionCooldown = 500;
    this.trail = [];
    this.damage = 0;
    // Mode 3: pre-built steering values
    this.trajectory = [];
    this.trajectoryIndex = 0;
  }
  fillTrajectory() {
    this.trajectory = [];
    this.trajectoryIndex = 0;
    // Pre-calculate steering offsets so we don't redo the math every frame
    for (let i = 0; i < TRAJECTORY_BUFFER_SIZE; i++) {
      let offset = Math.sin(i * AI_WOBBLE_SPEED + this.body.id)
        * AI_WOBBLE_AMOUNT;
      this.trajectory.push(offset);
    }
  }
  control() {
    let angle = this.body.angle;
    if (keyIsDown(UP_ARROW)) {
      let forceX = Math.sin(angle) * this.enginePower;
      let forceY = -Math.cos(angle) * this.enginePower;
      Matter.Body.applyForce(this.body, this.body.position, { x:
        forceX, y: forceY });
    }
    if (keyIsDown(DOWN_ARROW)) {
      let forceX = -Math.sin(angle) * this.enginePower;
      let forceY = Math.cos(angle) * this.enginePower;
      Matter.Body.applyForce(this.body, this.body.position, { x:
        forceX, y: forceY });
    }
    if (keyIsDown(LEFT_ARROW)) {
      Matter.Body.setAngularVelocity(this.body, -STEER_SPEED);
    }
    if (keyIsDown(RIGHT_ARROW)) {
      Matter.Body.setAngularVelocity(this.body, STEER_SPEED);
    }
  }
  limitSpeed() {
    let v = this.body.velocity;
    let speed = Math.sqrt(v.x * v.x + v.y * v.y);
    if (speed > this.maxSpeed) {
      let ratio = this.maxSpeed / speed;
      Matter.Body.setVelocity(this.body, {
        x: v.x * ratio,
        y: v.y * ratio
      });
    }
  }
  updateAI(mode) {
    if (!this.isOpponent) return;
    let speed = this.maxSpeed * BASIC_AI_SPEED_FACTOR;
    if (mode === 3 && this.trajectory.length > 0) {
      speed = this.maxSpeed * ADV_AI_SPEED_FACTOR;
      // Pull the next steering tweak from the pre-built array
      let storedOffset = this.trajectory[this.trajectoryIndex];
      this.heading += storedOffset;
      // Wrap around when we hit the end
      this.trajectoryIndex = (this.trajectoryIndex + 1) %
        this.trajectory.length;
    }
    Matter.Body.setVelocity(this.body, {
      x: Math.cos(this.heading) * speed,
      y: Math.sin(this.heading) * speed
    });
    Matter.Body.setAngle(this.body, this.heading + HALF_PI);
  }
  reverseHeading() {
    let now = millis();
    if (now - this.lastCollisionTime > this.collisionCooldown) {
      this.heading += PI;
      this.lastCollisionTime = now;
    }
  }
  turnAfterCarCollision() {
    let now = millis();
    if (now - this.lastCollisionTime > this.collisionCooldown) {
      let options = [-HALF_PI, HALF_PI];
      let choice = random(options);
      this.heading += choice;
      this.lastCollisionTime = now;
    }
  }
  updateTrail() {
    if (this.body.speed > 0.5) {
      this.trail.push({
        x: this.body.position.x,
        y: this.body.position.y,
        alpha: 120
      });
    }
    this.trail.forEach(point => point.alpha -= 3);
    this.trail = this.trail.filter(point => point.alpha > 0);
    if (this.trail.length > MAX_TRAIL_LENGTH) {
      this.trail.shift();
    }
  }
  drawTrail() {
    noStroke();
    for (let point of this.trail) {
      fill(red(this.colour), green(this.colour),
        blue(this.colour), point.alpha);
      circle(point.x, point.y, 12);
    }
  }
  applyDamage(amount) {
    this.damage += amount;
    if (this.damage > DAMAGE_MAX_CAP) this.damage =
      DAMAGE_MAX_CAP;
    // Scale power and speed down based on how damaged we are
    let damageFactor = 1 - (this.damage / 150);
    this.enginePower = this.baseEnginePower * damageFactor;
    this.maxSpeed = this.baseMaxSpeed * damageFactor;
  }
  draw() {
    push();
    translate(this.body.position.x, this.body.position.y);
    rotate(this.body.angle);
    rectMode(CENTER);
    fill(this.colour);
    stroke(40);
    strokeWeight(2);
    rect(0, 0, CAR_WIDTH, CAR_HEIGHT, 10);
    if (this.damage > 20) {
      fill(40, 40, 40, this.damage * 2);
      rect(0, 0, CAR_WIDTH - 10, CAR_HEIGHT - 15, 8);
    }
    fill(30);
    rect(0, -48, 55, 8, 4);
    rect(0, 48, 55, 8, 4);
    fill(220);
    rect(0, -15, 40, 20, 4);
    fill(255, 255, 150);
    circle(-15, -35, 8);
    circle(15, -35, 8);
    fill(80);
    noStroke();
    rect(0, -65, 40, 6);
    let healthPercentage = DAMAGE_MAX_CAP - this.damage;
    let healthWidth = map(healthPercentage, 0, DAMAGE_MAX_CAP, 0,
      40);
    fill(0, 220, 0);
    rectMode(CORNER);
    rect(-20, -68, healthWidth, 6);
    rectMode(CENTER);
    fill(255);
    noStroke();
    textAlign(CENTER, CENTER);
    textSize(10);
    text(this.type.toUpperCase(), 0, 20);
    pop();
  }
}
// GAME LOOPS & UTILITY SCENARIOS
function clearOpponents() {
  for (let car of opponentCars) {
    World.remove(world, car.body);
  }
  opponentCars = [];
}
function keyPressed() {
  if (key === 'i' || key === 'I') {
    spawnArmed = true;
  }
  if (key === '1') {
    currentMode = 1;
    createMode1Opponents();
  }
  if (key === '2') {
    currentMode = 2;
    createMode2Opponents();
  }
  if (key === '3') {
    currentMode = 3;
    createMode3Opponents();
  }
}
function mousePressed() {
  if (spawnArmed && isInsideStartZone(mouseX, mouseY) &&
    spawnPointIsClear(mouseX, mouseY)) {
    if (playerCar) {
      World.remove(world, playerCar.body);
    }
    playerCar = new Car(mouseX, mouseY, "player");
    World.add(world, playerCar.body);
    spawnArmed = false;
  }
}
function isInsideStartZone(x, y) {
  return (x > arena.x && x < arena.x + arena.startZoneW && y >
    arena.y && y < arena.y + arena.h);
}
function spawnPointIsClear(x, y) {
  if (playerCar) {
    let d = dist(x, y, playerCar.body.position.x,
      playerCar.body.position.y);
    if (d < SPAWN_CLEAR_DISTANCE) return false;
  }
  for (let i = 0; i < opponentCars.length; i++) {
    let d = dist(x, y, opponentCars[i].body.position.x,
      opponentCars[i].body.position.y);
    if (d < SPAWN_CLEAR_DISTANCE) return false;
  }
  return true;
}
function createMode1Opponents() {
  clearOpponents();
  let startX = arena.x + 80;
  let startY = arena.y + 120;
  let gap = 130;
  for (let i = 0; i < carNumbers; i++) {
    let type = i < 2 ? "standard" : "slow";
    let car = new Car(startX, startY + i * gap, type);
    Matter.Body.setStatic(car.body, true);
    opponentCars.push(car);
    World.add(world, car.body);
  }
}
function createMode2Opponents() {
  clearOpponents();
  for (let i = 0; i < carNumbers; i++) {
    let type = i < 2 ? "standard" : "slow";
    let pos = getRandomClearPosition();
    let car = new Car(pos.x, pos.y, type);
    car.isOpponent = true;
    car.heading = random(TWO_PI);
    opponentCars.push(car);
    World.add(world, car.body);
  }
}
function createMode3Opponents() {
  clearOpponents();
  for (let i = 0; i < carNumbers; i++) {
    let type = i < 2 ? "standard" : "slow";
    let pos = getRandomClearPosition();
    let car = new Car(pos.x, pos.y, type);
    car.isOpponent = true;
    car.heading = random(TWO_PI);
    // Build the steering array ahead of time
    car.fillTrajectory();
    opponentCars.push(car);
    World.add(world, car.body);
  }
}
function isPositionClear(x, y, minimumDistance) {
  for (let car of opponentCars) {
    let d = dist(x, y, car.body.position.x, car.body.position.y);
    if (d < minimumDistance) return false;
  }
  if (playerCar) {
    let d = dist(x, y, playerCar.body.position.x,
      playerCar.body.position.y);
    if (d < minimumDistance) return false;
  }
  return true;
}
function getRandomClearPosition() {
  for (let i = 0; i < RANDOM_SPAWN_ATTEMPTS; i++) {
    let x = random(arena.x + arena.startZoneW + 100, arena.x +
      arena.w - 100);
    let y = random(arena.y + 100, arena.y + arena.h - 100);
    if (isPositionClear(x, y, GENERAL_CLEAR_DISTANCE)) {
      return { x: x, y: y };
    }
  }
  return { x: arena.x + arena.w / 2, y: arena.y + arena.h / 2 };
}
function handleCollision(bodyA, bodyB) {
  for (let car of opponentCars) {
    if ((car.body === bodyA && walls.includes(bodyB)) || (car.body
      === bodyB && walls.includes(bodyA))) {
      car.reverseHeading();
      createBarrierPulse(car.body.position.x,
        car.body.position.y);
    }
  }
  if (playerCar) {
    if ((playerCar.body === bodyA && walls.includes(bodyB)) ||
      (playerCar.body === bodyB && walls.includes(bodyA))) {
      createBarrierPulse(playerCar.body.position.x,
        playerCar.body.position.y);
    }
  }
  let carA = findCarByBody(bodyA);
  let carB = findCarByBody(bodyB);
  if (carA && carB) {
    if (carA.isOpponent) carA.turnAfterCarCollision();
    if (carB.isOpponent) carB.turnAfterCarCollision();
    createImpactFlash((bodyA.position.x + bodyB.position.x) / 2,
      (bodyA.position.y + bodyB.position.y) / 2);
    carA.applyDamage(DAMAGE_PER_HIT);
    carB.applyDamage(DAMAGE_PER_HIT);
  }
}
function findCarByBody(body) {
  if (playerCar && playerCar.body === body) return playerCar;
  for (let car of opponentCars) {
    if (car.body === body) return car;
  }
  return null;
}
// Particle effects
function createBarrierPulse(x, y) {
  barrierPulses.push({ x: x, y: y, radius: 8, alpha: 180 });
}
function updateBarrierPulses() {
  for (let i = barrierPulses.length - 1; i >= 0; i--) {
    barrierPulses[i].radius += 4;
    barrierPulses[i].alpha -= 6;
    if (barrierPulses[i].alpha <= 0) {
      barrierPulses.splice(i, 1);
    }
  }
}
function drawBarrierPulses() {
  noFill();
  for (let pulse of barrierPulses) {
    stroke(80, 180, 255, pulse.alpha);
    strokeWeight(4);
    circle(pulse.x, pulse.y, pulse.radius);
  }
}
function createImpactFlash(x, y) {
  impactFlashes.push({ x: x, y: y, radius: 10, alpha: 255 });
}
function updateImpactFlashes() {
  for (let i = impactFlashes.length - 1; i >= 0; i--) {
    impactFlashes[i].radius += 3;
    impactFlashes[i].alpha -= 8;
    if (impactFlashes[i].alpha <= 0) {
      impactFlashes.splice(i, 1);
    }
  }
}
function drawImpactFlashes() {
  noFill();
  for (let flash of impactFlashes) {
    stroke(255, 220, 50, flash.alpha);
    strokeWeight(3);
    circle(flash.x, flash.y, flash.radius);
  }
}
