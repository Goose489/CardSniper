import os
import subprocess


def pytest_configure(config):
    """Seed a user + session in Mongo and export TEST_SESSION_TOKEN."""
    if os.environ.get("TEST_SESSION_TOKEN"):
        return
    script = """
use('test_database');
var userId = 'test-user-ci';
var token = 'test_session_ci_fixed';
db.users.deleteMany({user_id: userId});
db.user_sessions.deleteMany({user_id: userId});
db.users.insertOne({user_id: userId, email: 'test.ci@example.com', name: 'CI Test User', picture: '', created_at: new Date()});
db.user_sessions.insertOne({user_id: userId, session_token: token, expires_at: new Date(Date.now() + 7*24*60*60*1000), created_at: new Date()});
print(token);
"""
    try:
        r = subprocess.run(["mongosh", "--quiet", "--eval", script], capture_output=True, text=True, timeout=15)
        for line in r.stdout.splitlines():
            line = line.strip()
            if line.startswith("test_session_ci_fixed"):
                os.environ["TEST_SESSION_TOKEN"] = line
                return
        os.environ["TEST_SESSION_TOKEN"] = "test_session_ci_fixed"
    except Exception as e:
        print(f"Seed failed: {e}")
