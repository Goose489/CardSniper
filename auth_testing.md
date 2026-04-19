Auth-Gated App Testing Playbook (Emergent Google Auth)
=======================================================

Step 1: Create Test User & Session
```
mongosh --eval "
use('test_database');
var userId = 'test-user-' + Date.now();
var sessionToken = 'test_session_' + Date.now();
db.users.insertOne({
  user_id: userId,
  email: 'test.user.' + Date.now() + '@example.com',
  name: 'Test User',
  picture: 'https://via.placeholder.com/150',
  created_at: new Date()
});
db.user_sessions.insertOne({
  user_id: userId,
  session_token: sessionToken,
  expires_at: new Date(Date.now() + 7*24*60*60*1000),
  created_at: new Date()
});
print('Session token: ' + sessionToken);
print('User ID: ' + userId);
"
```

Step 2: Test Backend API
```
curl -X GET "$API/api/auth/me" -H "Authorization: Bearer $TOKEN"
curl -X GET "$API/api/watchlist" -H "Authorization: Bearer $TOKEN"
```

Step 3: Browser Testing — set `session_token` cookie (httpOnly, secure, sameSite=None) then navigate.

Checklist
- user document has `user_id` field (custom UUID)
- session `user_id` matches user's `user_id`
- all queries use `{"_id": 0}` projection
- backend reads token from cookie first then Authorization header
- `/api/auth/me` returns user data
- Dashboard loads without redirect
