import React, { useState } from "react";
import axios from "axios";
import "./Login&Register.css"; // Ensure filename matches

function Login({ setLoggedIn, setUserId }) {
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!username || !password) return alert("Enter credentials");
    try {
      setLoading(true);
      const res = await axios.post("http://127.0.0.1:8000/login", { username, password });
      localStorage.setItem("token", res.data.access_token);
      localStorage.setItem("user_id", res.data.user_id);
      setUserId(res.data.user_id);
      setLoggedIn(true);
    } catch (err) {
      alert(err.response?.data?.detail || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    if (!username || !email || !password) return alert("Fill all fields");
    try {
      setLoading(true);
      await axios.post("http://127.0.0.1:8000/register", { username, email, password });
      alert("Registration successful. Proceed to login.");
      setIsRegister(false);
    } catch (err) {
      alert(err.response?.data?.detail || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-viewport">
      <div className="auth-card">
        <h1>🛰 BISAG-N</h1>
        <h3>{isRegister ? "Agent Registration" : "Satellite Analytics"}</h3>

        <div className="input-container">
          <input
            type="text"
            placeholder="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />

          {isRegister && (
            <input
              type="email"
              placeholder="Email Address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}

          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <button className="auth-btn" onClick={isRegister ? handleRegister : handleLogin} disabled={loading}>
          {loading ? "Processing..." : (isRegister ? "Create Account" : "Access System")}
        </button>

        <div className="auth-footer">
          <p>
            {isRegister ? "Already an operative?" : "New user?"}
            <span className="auth-link" onClick={() => setIsRegister(!isRegister)}>
              {isRegister ? " Login here" : " Register here"}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}

export default Login;