"use strict";

// Platno i 2D kontekst kroz koji iscrtavamo tekst i pravokutnike.
const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const WIDTH = canvas.width;
const HEIGHT = canvas.height;

// Stalne dimenzije i razmaci u pikselima te brzine u pikselima u sekundi.
const ROWS = 5;
const COLUMNS = 10;
const BRICK_COUNT = ROWS * COLUMNS;
const BRICK_WIDTH = 48;
const BRICK_HEIGHT = 16;
const GAP_X = 30;
const GAP_Y = 15;
const FIRST_ROW_Y = 56;
const FIRST_COLUMN_X = (WIDTH - COLUMNS * BRICK_WIDTH - (COLUMNS - 1) * GAP_X) / 2;
const START_SPEED = 280;
const MAX_SPEED = 410;
const PADDLE_SPEED = 560;
const BALL_HALF = 5;
const FONT = "Helvetica, Verdana, sans-serif";
const BEST_KEY = "breakoutBestScore";

// Svaki red ima svoju zadanu RGB boju, od gornjeg prema donjem.
const colors = [
    "rgb(153, 51, 0)",
    "rgb(255, 0, 0)",
    "rgb(255, 153, 204)",
    "rgb(0, 255, 0)",
    "rgb(255, 255, 153)"
];

// Palicu spremamo kao pravokutnik, a lopticu kao središte i vektor brzine.
const paddle = { x: 0, y: HEIGHT - 32, width: 132, height: 14 };
const ball = { x: 0, y: 0, vx: 0, vy: 0, speed: START_SPEED };
const bricks = [];
const pressed = new Set();
let state = "ready";
let score = 0;
let lastFrame;
// Čitamo rekord prijašnjih partija. Prvi put rezultat je 0.
let best = Number(localStorage.getItem(BEST_KEY)) || 0;

// Ispunjava pravokutnik bojom, s osvijetljenim gornjim i lijevim rubom.
function drawBlock(x, y, width, height, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
    ctx.fillRect(x, y, width, 2);
    ctx.fillRect(x, y + 2, 2, height - 2);
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(x + 2, y + height - 2, width - 2, 2);
    ctx.fillRect(x + width - 2, y + 2, 2, height - 4);
}

// Crta natpis po sredini i vraća donji rub slova za položaj podnaslova.
function drawCenteredText(text, size, color) {
    ctx.fillStyle = color;
    ctx.font = `bold ${size}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    // Stvarne visine slova omogućuju okomito centriranje natpisa.
    const metrics = ctx.measureText(text);
    const baseline = (HEIGHT + metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
    ctx.fillText(text, WIDTH / 2, baseline);
    return baseline + metrics.actualBoundingBoxDescent;
}

// Nakon čišćenja platna iscrtava rezultate, igru i poruku trenutačnog stanja.
function draw() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = "white";
    ctx.font = `16px ${FONT}`;
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillText(`Score: ${score}`, 20, 20);
    ctx.textAlign = "right";
    ctx.fillText(`Best: ${best}`, WIDTH - 100, 20);

    if (state === "ready") {
        const titleBottom = drawCenteredText("BREAKOUT", 36, "white");
        const prompt = "Press SPACE to begin";
        ctx.font = `italic bold 18px ${FONT}`;
        // Gornji rub slova podnaslova počinje 10 piksela ispod naslova.
        ctx.fillText(prompt, WIDTH / 2, titleBottom + 10 + ctx.measureText(prompt).actualBoundingBoxAscent);
        return;
    }

    // Sve objekte crtamo istom funkcijom za sjenčanje rubova.
    for (const brick of bricks) {
        drawBlock(brick.x, brick.y, BRICK_WIDTH, BRICK_HEIGHT, brick.color);
    }
    drawBlock(paddle.x, paddle.y, paddle.width, paddle.height, "#ddd");
    drawBlock(ball.x - BALL_HALF, ball.y - BALL_HALF, BALL_HALF * 2, BALL_HALF * 2, "#eee");

    if (state === "lost") {
        drawCenteredText("GAME OVER", 40, "yellow");
    } else if (state === "won") {
        drawCenteredText("YOU WIN!", 40, "yellow");
    }
}

// Stvara mrežu cigli i lansira lopticu iz sredine palice pod kutom od 45°.
function start() {
    for (let row = 0; row < ROWS; row++) {
        for (let column = 0; column < COLUMNS; column++) {
            bricks.push({
                x: FIRST_COLUMN_X + column * (BRICK_WIDTH + GAP_X),
                y: FIRST_ROW_Y + row * (BRICK_HEIGHT + GAP_Y),
                color: colors[row]
            });
        }
    }

    paddle.x = (WIDTH - paddle.width) / 2;
    ball.x = paddle.x + paddle.width / 2;
    ball.y = paddle.y - BALL_HALF;
    const component = START_SPEED / Math.SQRT2;
    ball.vx = Math.random() < 0.5 ? -component : component;
    ball.vy = -component;
    state = "playing";
    // Prvi kadar pokazuje početne položaje prije pomicanja.
    draw();
    requestAnimationFrame(animate);
}

// Pronalazi pogođenu ciglu i određuje stranu udara iz prethodnog položaja.
function hitBrick(previousX, previousY) {
    for (let i = 0; i < bricks.length; i++) {
        const { x, y } = bricks[i];
        const right = x + BRICK_WIDTH;
        const bottom = y + BRICK_HEIGHT;
        if (ball.x + BALL_HALF < x || ball.x - BALL_HALF > right ||
            ball.y + BALL_HALF < y || ball.y - BALL_HALF > bottom) {
            continue;
        }

        // Uzimamo rubove proširene za pola loptice jer pratimo njezino središte.
        const edgeX = ball.vx > 0 ? x - BALL_HALF : right + BALL_HALF;
        const edgeY = ball.vy > 0 ? y - BALL_HALF : bottom + BALL_HALF;
        const timeX = ball.vx === 0 ? -Infinity : (edgeX - previousX) / ball.vx;
        const timeY = ball.vy === 0 ? -Infinity : (edgeY - previousY) / ball.vy;
        // Ulazak kroz obje osi gotovo istodobno računamo kao udar u kut.
        const corner = Math.abs(timeX - timeY) * ball.speed <= 2;
        if (corner || timeX > timeY) {
            ball.x = edgeX;
            ball.vx = -ball.vx;
        }
        if (corner || timeY >= timeX) {
            ball.y = edgeY;
            ball.vy = -ball.vy;
        }
        if (corner) {
            const newSpeed = ball.speed + (MAX_SPEED - ball.speed) * 0.12;
            ball.vx *= newSpeed / ball.speed;
            ball.vy *= newSpeed / ball.speed;
            ball.speed = newSpeed;
        }

        // Uklanjamo ciglu, dodajemo bod i spremamo rekord odmah kad je oboren.
        bricks.splice(i, 1);
        score++;
        if (score > best) {
            best = score;
            localStorage.setItem(BEST_KEY, best);
        }
        if (score === BRICK_COUNT) {
            state = "won";
        }
        return;
    }
}

// Izvodi mali pomak loptice i palice te provjerava sve vrste sudara.
function update(seconds) {
    const direction = Number(pressed.has("ArrowRight")) - Number(pressed.has("ArrowLeft"));
    // Palica ostaje unutar platna i kad igrač drži strelicu.
    paddle.x = Math.max(0, Math.min(WIDTH - paddle.width, paddle.x + direction * PADDLE_SPEED * seconds));

    const previousX = ball.x;
    const previousY = ball.y;
    ball.x += ball.vx * seconds;
    ball.y += ball.vy * seconds;

    // Bočni rubovi odbijaju lopticu vodoravno, a gornji rub okomito.
    if (ball.x <= BALL_HALF || ball.x >= WIDTH - BALL_HALF) {
        ball.x = Math.max(BALL_HALF, Math.min(WIDTH - BALL_HALF, ball.x));
        ball.vx = -ball.vx;
    }
    if (ball.y <= BALL_HALF) {
        ball.y = BALL_HALF;
        ball.vy = -ball.vy;
    }

    // Palica odbija samo silaznu lopticu pri prelasku preko njezina vrha.
    if (ball.vy > 0 && previousY + BALL_HALF <= paddle.y &&
        ball.y + BALL_HALF >= paddle.y &&
        ball.x + BALL_HALF >= paddle.x && ball.x - BALL_HALF <= paddle.x + paddle.width) {
        const offset = (ball.x - paddle.x - paddle.width / 2) / (paddle.width / 2);
        // Udar bliže kraju palice daje širi kut, uz zadržavanje brzine.
        const angle = Math.max(-1, Math.min(1, offset)) * Math.PI / 3;
        ball.y = paddle.y - BALL_HALF;
        ball.vx = Math.sin(angle) * ball.speed;
        ball.vy = -Math.cos(angle) * ball.speed;
    }

    // Donji rub završava partiju kad cijela loptica napusti platno.
    if (ball.y - BALL_HALF >= HEIGHT) {
        state = "lost";
        return;
    }
    hitBrick(previousX, previousY);
}

// Pogoni animaciju; mali koraci sprečavaju preskakanje rubova objekata.
function animate(now) {
    const seconds = Math.min((now - (lastFrame ?? now)) / 1000, 0.04);
    lastFrame = now;
    const steps = Math.ceil(seconds * MAX_SPEED / 2);
    for (let step = 0; step < steps && state === "playing"; step++) {
        update(seconds / steps);
    }
    // I zadnji kadar se crta kako bi se odmah vidjela završna poruka.
    draw();
    if (state === "playing") {
        requestAnimationFrame(animate);
    }
}

// Registriramo početak igre i držanje tipki, uz blokiranje pomicanja stranice.
window.addEventListener("keydown", (event) => {
    if (event.code === "Space" || event.code === "ArrowLeft" || event.code === "ArrowRight") {
        event.preventDefault();
    }
    if (event.code === "Space" && state === "ready") {
        start();
    }
    pressed.add(event.code);
});

// Otpuštanje tipke ili izlazak iz prozora prekida pomicanje palice.
window.addEventListener("keyup", (event) => pressed.delete(event.code));
window.addEventListener("blur", () => pressed.clear());

// Odmah nakon učitavanja prikazujemo početni zaslon.
draw();
