// receiving user input
app.post('/create-session', (req, res) => {
    const { playerName } = req.body;

    // authentication check
    if (!req.session.user) {
        return res.status(401).send("Please login first ❌");
    }

    // generate session data
    const hostUserId = req.session.user.id; 
    const roomCode = Math.floor(100000 + Math.random() * 900000).toString();

    // creating game session
    const sqlSession = 'INSERT INTO game_sessions (host_user_id, room_code, status, is_answering_time) VALUES (?, ?, ?, ?)';
    
    db.query(sqlSession, [hostUserId, roomCode, 'Waiting', 0], (err, sessionResult) => {
        if (err) {
            console.error("Session Table Error:", err);
            return res.status(500).send("Database Error while creating session");
        }

        // get session id
        const sessionId = sessionResult.insertId; 

        // add host as first player
        const sqlPlayer = 'INSERT INTO session_player (session_id, user_id, player_name, join_time, coins_balance, points_balance) VALUES (?, ?, ?, NOW(), 0, 0)';
        
        db.query(sqlPlayer, [sessionId, hostUserId, playerName], (err) => {
            if (err) {
                console.error("Player Table Error:", err);
                return res.status(500).send("Error while adding player");
            }
            res.redirect(`/lobby/${roomCode}`);
        });
    });
});