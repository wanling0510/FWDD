app.post('/join-session', async (req, res) => {
    const { roomCode, playerName } = req.body;
    const currentUserId = req.session.userId;

    try {
        // 1. Check if the room exists and is still in 'Waiting' status
        const [sessions] = await db.execute(
            'SELECT session_id FROM game_sessions WHERE room_code = ? AND status = "waiting"',
            [roomCode]
        );

        if (sessions.length === 0) {
            return res.send("Invalid Room Code or Game already started.");
        }

        const sessionId = sessions[0].session_id;

        // 2. Insert the player into the session_player table
        await db.execute(
            'INSERT INTO session_player (session_id, user_id, player_name, join_time, coins_balance, points_balance) VALUES (?, ?, ?, NOW(), 0, 0)',
            [sessionId, currentUserId, playerName]
        );

        // Success
        res.redirect(`/lobby/${roomCode}`);

    } catch (err) {
        console.error(err);
        res.status(500).send("Error while joining session");
    }
});