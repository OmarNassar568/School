# Mini-Project 2: Two-Player Tic Tac Toe

**Note: Mini-projects 1 and 2 are weighted equally regardless of the point value in each grading scheme.**

In this miniproject, you'll extend the Tic Tac Toe game from tutorial 5 to be asynchronous. The template given to you doesn't have any functionality for the tic tac toe game, but as a starting point you can copy over your solution for Tutorial 5 (some parts will need to change). The game will run in two browser tabs using [`BroadcastChannel`](https://developer.mozilla.org/en-US/docs/Web/API/Broadcast_Channel_API) to communicate between tabs of your browser to simulate a two-player game (i.e., when you are testing you can pretend to be both players by switching between tabs). The asynchronous behaviour would be similar for an online game, but doing real networking is beyond this course. The basic communication setup is done for you in the starter code. (BroadcastChannel was not covered in class and will not be on the exam.) You will extend it so that the tic tac toe moves are sent and handled asynchronously, just like the chat messages in the starter code.

You get two files to start:
* index.html: This is the webpage. All required buttons/fields are there, you don't need to change it.
* scripts.js: The basic code for the connection and chat are already there, plus some convenience functions to get the values of different items on the page. You will need to fill in at least the functions at the bottom to implement the required functionality -- you may find it useful to add extra 'helper' code similar to `addChatLine` or `onMessage` in the template.

I recommend that to start you test the functionality that is already there. With both index.html and scripts.js in the same folder:

* Open index.html in **two** tabs
* Keep the default room and click connect on each tab.
* Type a message in the chat box on one tab and ensure you can see it in the other.
* Repeat with the other tab.

If this step does not work in your browser, ask for help as soon as possible.

# Messages

Messages sent through the connection will be used for communication. Which tab is the host and which is the guest depends on which starts the game. The host plays `'X'` and moves first. The guest plays `'O'`. You should use the message formats below. We won't be autograding for message format, but you need to make sure the host and guest send and expect exactly the same format/spelling as each other.

| Message | Purpose/Timing |
| --- | --- |
| `{ type: 'chat', text }` | Chat message (done for you) |
| `{ type: 'hello' }` | Sent by guest every second until a host answers |
| `{ type: 'welcome', to }` | Host sends after receiving `hello`; `to` is the guest's id |
| `{ type: 'move', index, n }` | Sent after each click. `index` is 0-8, `n` is the move number (0, 1, 2…) |
| `{ type: 'forfeit' }` | Sent by the player who ran out of time when `TURN_TIME_MS` has passed |

Every message also has a `from` property (the sender's tab id), which `conn.send` adds automatically.

# Steps

### Step 1: `checkWinner`

You can start this part before we see asynchronous functions. For testing, store the board as an array of 9 values (`'X'`, `'O'`, or `null`). (You might want to write another function to get the array from the cells in the table.) `checkWinner` should take this array as a parameter.

The rules of tic tac toe are that if a player (`'X'` or `'O'`) fills in a line (vertical, horizontal, or diagonal) they win. Fill in `checkWinner` to return whichever player won (`'X'` or `'O'` if someone has won, `'draw'` if the board is full with no winner, or `null`). One approach to check is to hardcode winning combinations of array indices (corresponding to horizontal/vertical/diagonal) since there are only 8. You can test this step either by calling `checkWinner` in the console with game states, or by copying your tutorial 5 code and playing an actual game (you will need to read `board` from the cells).

### Step 2: `waitForClick`

This will later be called in `playGame` to pause the function until the player clicks something. The starter code you are given returns a promise that will resolve when any cell is clicked. You need to change the function to not resolve until an **empty** cell is clicked. **Hint:** If the cell is not empty, you can do a `return` in the handler function without calling `stop`; this will leave the handler in place until another cell is clicked.

### Step 3: `waitForMessage`

This will be similar to `waitForClick` (but you write it this time), except it should take an array `types` and use `conn.onMessage` from the connection. (The `timeoutMs` parameter in the starter code is for Step 6; ignore it for now.)

Ignore any message whose `msg.type` is not in the `types` array. For a message of the correct type, stop the handler and resolve the Promise with value `msg`. You can type the following code in the console in one tab to test:

```js
waitForMessage(['test']).then(m => console.log('got', m))
```

And in the other:

```js
conn.send({ type: 'test' })
```

### Step 4: `startAsHost` and `startAsGuest`

BroadcastChannel does not store messages. If the guest says hello before the host is listening, that hello is lost, so it needs to be repeated.

In `startAsHost`, use `waitForMessage` to wait until a message with type `'hello'` is received. The resolved value of the promise will be the message. Use the `from` property of the message to set `opponentId`. Send a message `conn.send({ type: 'welcome', to: opponentId });` then call `playGame('X')`.

In `startAsGuest`, in a loop, send `{ type: 'hello' }` and wait for a `'welcome'` message whose `to` equals `conn.id`. When it arrives, set `opponentId` to the `from` property of the welcome message, leave the loop, and call `playGame('O')`. 

In Step 7 you'll come back and modify this step to wait for only 1 second for a welcome message before repeating `hello`. For now, you can use `waitForMessage` without any timeout, and **test by clicking Host in one tab first, then join in the other**.

### Step 5: `playGame`

`playGame` should take a parameter `myMark` that will be `'X'` or `'O'` (the letter O, not zero).

Create an empty board, and set `turn = 'X'` and `let moveNumber = 0`. Show `myMark` in `me-lbl`.

In a loop while there is no winner (check with `checkWinner`):

1. Show `turn` in `next-lbl`.
2. On this tab's turn, use `await waitForClick(board)` to wait for the click, update the board and the cell, then send `{ type: 'move', index, n: moveNumber }`.
3. On the other tab's turn, use `await waitForMessage(['move'])` to receive the move, then update the board and the cell.
4. Add 1 to `moveNumber` and switch `turn`.

After the loop, show "You win!", "You lose." or "It's a draw!" in `game-over-lbl`.

Test a full game in two tabs. Clicking during the opponent's turn should do nothing.

### Step 6: Add a timeout to `waitForMessage` and `waitForClick`

Add a `timeoutMs` parameter to `waitForClick` (so it becomes `waitForClick(board, timeoutMs)`) and start using the `timeoutMs` parameter of `waitForMessage`. It should take the time in milliseconds.

Use `setTimeout()` in each function to make a timeout for the time specified in the parameter such that if the time runs out the promise resolves with `null`. You will likely need to take advantage of the fact that **a promise can only resolve once**: that is, if you `resolve()` in the callback function for `setTimeout()`, this only affects the promise if it hasn't resolved already. Remember to call the stop function for the handlers where needed--the functions returned by `onCellClick` and `onMessage` are also written so they can be called more than once.

*Note:* In a real working game, it would be a better practice to clear the timer with a function called `clearTimeout` which ensures the callback for the timer doesn't run subsequently. To keep it simple, you can just take advantage of the fact that nothing happens if the stop function or resolve for the promise run twice (although keeping the timer running takes some browser resources).

### Step 7: Add a timer to `startAsGuest`

Use `waitForMessage` to have the guest wait for 1000ms (1 second) on each iteration of the loop before resending the `hello` message. After this step it no longer matters which tab clicks first.

### Step 8: Add a turn time limit to `playGame`

`TURN_TIME_MS` starts at the equivalent of 60 seconds: consider changing it to a smaller amount for testing (but don't forget to change it back).

Use `waitForClick` with `TURN_TIME_MS` to handle the forfeit. When it's the player's turn, if `waitForClick` returns `null` (i.e., the time ran out), send `{ type: 'forfeit' }`, show "You ran out of time. You lose." in `game-over-lbl`, and **`return` from `playGame`** (so the end-of-game message after the loop doesn't overwrite it).

When it's the other player's turn, wait for a `'move'` or `'forfeit'` message with `TURN_TIME_MS + 1000` ms. If the `forfeit` message is received or the value from `waitForMessage` is `null`, show "No move from your opponent in time. You win!" in `game-over-lbl` and **`return` from `playGame`**. `null` corresponds to receiving nothing, such as if the connection dropped; the extra 1000ms gives some time for the message to arrive.

### Step 9: `startCountdown(ms)`

This function is partially done for you. `setInterval` takes a callback and executes it at the interval specified until `clearInterval` is called. You start with code that gets the number of seconds left. You just modify the code so that `timer-lbl` is set to `secondsLeft`, and is cleared by the returned stop function.

Add `startCountdown` to `playGame`: start it at the beginning of each turn and stop it (with the returned function) when the turn ends, including when the turn ends with a forfeit.

**Note:** The game as set up allows "cheating" if one tab was running modified code that let them click on occupied cells, or sent a message directly. This is fine for this assignment -- you can try it out if you'd like, but you're not required to fix it. Your code will only be tested with two tabs running your own code and through clicking buttons; this means for example you must make sure illegal moves are disabled to clicks, but not that the other side checks the move. 

# Submission and Grading

Submit in the gradescope dropbox, and don't change the filenames (from index.html and script.js).

### Grading: Functionality

Your code will be tested mostly by playing the game to see if each part works. If the game works completely, we'll test by clicking and playing. If some parts are broken, you can still get credit for individual functions which we'll test in the console. Each section will get partial marks for partial functionality.

| Points | Functionality | 
| --- | --- |
| 1 | `checkWinner` returns `'X'`, `'O'`, `'draw'` or `null` correctly for all 8 winning lines and a full board 
| 1 | `waitForClick` ignores clicks on taken cells and resolves with `null` when the timer runs out 
| 1 | `waitForMessage` ignores messages of other types and resolves with `null` when the timer runs out 
| 1 | Host and guest connect with `hello`/`welcome` (the guest resends `hello` every second), and both set `opponentId` 
| 2 | The game can be correctly played across two tabs. The host plays X and moves first, turns alternate, clicking during the opponent's turn does nothing, `me-lbl` and `next-lbl` are shown, and the correct win/lose/draw message is shown in `game-over-lbl` in both tabs 
| 1 | Turn time limit: a player who doesn't move in `TURN_TIME_MS` loses, `forfeit` is sent, both tabs show the correct message, and the game stops. If one tab is closed during it's turn, the other should display the correct message after the turn ends.
| 1 | `timer-lbl` counts down during each turn and is cleared when the turn ends 

### Grading: Code Quality

There will be 1 point for clear, commented code with meaningful variable names. There will also be 1 point for using the async functions correctly and not using global variables inappropriately.
