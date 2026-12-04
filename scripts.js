// Look up DOM element for board index 0..8 (HTML ids are 1-based)
function cell(index) {
    return document.getElementById('c' + (index + 1));
}

// Update visible mark ('X' or 'O') inside a board cell
function setCell(index, mark) {
    cell(index).textContent = mark;
}

// Update text of a status or label element by id
function setLabel(id, text) {
    document.getElementById(id).textContent = text;
}

// Append a line to chat and auto-scroll to bottom
function addChatLine(text) {
    const chatLog = document.getElementById('chat-log');
    chatLog.value += text + '\n';
    chatLog.scrollTop = chatLog.scrollHeight;
}

// Pass cell index explicitly instead of reading event.target
const cellClickHandlers = [];
for (let i = 0; i < 9; i++) {
    cell(i).onclick = () => {
        // Iterate a shallow copy so removing a handler mid-loop doesn't skip items
        for (const handler of [...cellClickHandlers]) {
            handler(i);
        }
    };
}

// Register a click listener and return an unsubscribe callback
function onCellClick(handler) {
    cellClickHandlers.push(handler);
    return () => {
        const pos = cellClickHandlers.indexOf(handler);
        if (pos !== -1) cellClickHandlers.splice(pos, 1);
    };
}

class Connection {
    constructor(room) {
        // Short random tag so tabs can identify each other in the room
        this.id = Math.random().toString(36).slice(2, 6);
        this.channel = new BroadcastChannel('tictactoe-' + room);
        this.handlers = [];

        // BroadcastChannel only fires on other tabs in the same room
        this.channel.onmessage = (event) => {
            const msg = event.data;
            console.log('received', msg);
            for (const handler of [...this.handlers]) {
                handler(msg);
            }
        };
    }

    send(msg) {
        // Attach sender id so recipients know which tab sent the message
        const fullMsg = { ...msg, from: this.id };
        console.log('sent', fullMsg);
        this.channel.postMessage(fullMsg);
    }

    onMessage(handler) {
        this.handlers.push(handler);
        return () => {
            this.handlers = this.handlers.filter(h => h !== handler);
        };
    }
}

let conn = null;

document.getElementById('connect-btn').onclick = () => {
    // Fall back to room-1 if the room input is left blank
    const room = document.getElementById('room-txt').value || 'room-1';
    conn = new Connection(room);
    setLabel('tab-lbl', 'Connected as tab ' + conn.id);

    // Lock room setup once connected and enable game/chat controls
    document.getElementById('connect-btn').disabled = true;
    document.getElementById('room-txt').disabled = true;
    document.getElementById('host-btn').disabled = false;
    document.getElementById('join-btn').disabled = false;
    document.getElementById('chat-txt').disabled = false;
    document.getElementById('chat-btn').disabled = false;

    conn.onMessage((msg) => {
        if (msg.type === 'chat') {
            addChatLine(msg.from + ': ' + msg.text);
        }
    });
};

document.getElementById('chat-btn').onclick = () => {
    const input = document.getElementById('chat-txt');
    if (input.value === '') return;
    conn.send({ type: 'chat', text: input.value });
    // Echo locally since BroadcastChannel does not deliver back to sender
    addChatLine('me: ' + input.value);
    input.value = '';
};

document.getElementById('host-btn').onclick = () => {
    // Prevent picking both roles or starting twice
    document.getElementById('host-btn').disabled = true;
    document.getElementById('join-btn').disabled = true;
    startAsHost();
};

document.getElementById('join-btn').onclick = () => {
    // Prevent picking both roles or starting twice
    document.getElementById('host-btn').disabled = true;
    document.getElementById('join-btn').disabled = true;
    startAsGuest();
};

const TURN_TIME_MS = 60 * 1000;
let opponentId = null;

// All 3 rows, 3 columns, and 2 diagonals on the 3x3 board
const WIN_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
];

function checkWinner(board) {
    for (const [a, b, c] of WIN_LINES) {
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            return board[a];
        }
    }

    // Only a draw once every square is filled with no winner
    if (board.every((cellValue) => cellValue !== null)) {
        return 'draw';
    }

    return null;
}

function waitForClick(board, timeoutMs) {
    return new Promise((resolve) => {
        let timerId = null;

        const stop = onCellClick((index) => {
            // Leave handler active if cell is already taken
            if (board[index] !== null) {
                return;
            }
            if (timerId !== null) {
                clearTimeout(timerId);
            }
            stop();
            resolve(index);
        });

        // Resolve null on timeout; Promise ignores any later resolve call
        if (typeof timeoutMs === 'number') {
            timerId = setTimeout(() => {
                stop();
                resolve(null);
            }, timeoutMs);
        }
    });
}

function waitForMessage(types, timeoutMs) {
    return new Promise((resolve) => {
        let timerId = null;

        const stop = conn.onMessage((msg) => {
            if (!types.includes(msg.type)) {
                return;
            }
            if (timerId !== null) {
                clearTimeout(timerId);
            }
            stop();
            resolve(msg);
        });

        // Resolve null on timeout; Promise ignores any later resolve call
        if (typeof timeoutMs === 'number') {
            timerId = setTimeout(() => {
                stop();
                resolve(null);
            }, timeoutMs);
        }
    });
}

async function startAsHost() {
    setLabel('game-over-lbl', 'Waiting for someone to join...');
    const helloMsg = await waitForMessage(['hello']);
    opponentId = helloMsg.from;
    // Address welcome back to the joining tab's id
    conn.send({ type: 'welcome', to: opponentId });
    setLabel('game-over-lbl', '');
    await playGame('X');
}

async function startAsGuest() {
    setLabel('game-over-lbl', 'Looking for a host...');
    // Retry hello every second since BroadcastChannel doesn't buffer missed messages
    while (true) {
        conn.send({ type: 'hello' });
        const welcomeMsg = await waitForMessage(['welcome'], 1000);
        // Ignore welcome messages meant for other tabs
        if (welcomeMsg && welcomeMsg.to === conn.id) {
            opponentId = welcomeMsg.from;
            break;
        }
    }
    setLabel('game-over-lbl', '');
    await playGame('O');
}

// X always moves first in Tic-Tac-Toe
function nextMark(currentMark) {
    return currentMark === 'X' ? 'O' : 'X';
}

async function playGame(myMark) {
    const board = Array(9).fill(null);
    let turn = 'X';
    let moveNumber = 0;

    setLabel('me-lbl', myMark);
    setLabel('game-over-lbl', '');

    while (checkWinner(board) === null) {
        setLabel('next-lbl', turn);
        const stopTimer = startCountdown(TURN_TIME_MS);

        if (turn === myMark) {
            const index = await waitForClick(board, TURN_TIME_MS);
            stopTimer();

            // Return early so end-of-game text doesn't overwrite forfeit message
            if (index === null) {
                conn.send({ type: 'forfeit' });
                setLabel('game-over-lbl', 'You ran out of time. You lose.');
                return;
            }

            // Sync local state and UI before broadcasting the move
            board[index] = myMark;
            setCell(index, myMark);
            conn.send({ type: 'move', index, n: moveNumber });
        } else {
            // Extra 1000ms buffer for opponent move/forfeit message arrival
            const msg = await waitForMessage(['move', 'forfeit'], TURN_TIME_MS + 1000);
            stopTimer();

            // Null means timeout or dropped/closed tab
            if (msg === null || msg.type === 'forfeit') {
                setLabel('game-over-lbl', 'No move from your opponent in time. You win!');
                return;
            }

            board[msg.index] = turn;
            setCell(msg.index, turn);
        }

        moveNumber += 1;
        turn = nextMark(turn);
    }

    // Clear active turn indicator once the game finishes
    setLabel('next-lbl', '');
    const winner = checkWinner(board);

    if (winner === myMark) {
        setLabel('game-over-lbl', 'You win!');
    } else if (winner === 'draw') {
        setLabel('game-over-lbl', "It's a draw!");
    } else {
        setLabel('game-over-lbl', 'You lose.');
    }
}

function startCountdown(ms) {
    const endTime = Date.now() + ms;
    const show = () => {
        // Clamp at 0 so the final tick never shows negative seconds
        const secondsLeft = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
        setLabel('timer-lbl', secondsLeft);
    };
    show();
    // Poll every 250ms so displayed seconds stay snappy
    const interval = setInterval(show, 250);
    return () => {
        clearInterval(interval);
        setLabel('timer-lbl', '');
    };
}  