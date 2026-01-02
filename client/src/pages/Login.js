import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSocket } from '../context/SocketContext';
import './Login.css';

const Login = ({ setUser }) => {
  const navigate = useNavigate();
  const { socket, isConnected } = useSocket();
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError('Popunite sva polja');
      return;
    }

    setLoading(true);
    setError('');

    const event = isRegister ? 'register' : 'login';
    socket.emit(event, { username, password }, (response) => {
      setLoading(false);
      if (response.success) {
        setUser(response.user);
        navigate('/dashboard');
      } else {
        setError(response.message);
      }
    });
  };

  return (
    <div className="login-page">
      <div className="login-card fade-in">
        <button className="back-link" onClick={() => navigate('/')}>
          ← Nazad
        </button>
        
        <div className="login-header">
          <span className="login-icon">🎙️</span>
          <h1>{isRegister ? 'Registracija' : 'Prijava'}</h1>
          <p>Voditelj kviza</p>
        </div>

        {!isConnected && (
          <div className="connection-warning">
            <div className="spinner"></div>
            Povezivanje...
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="input-group">
            <label>Korisnicko ime</label>
            <input
              type="text"
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Unesite username"
            />
          </div>

          <div className="input-group">
            <label>Lozinka</label>
            <input
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Unesite lozinku"
            />
          </div>

          {error && <div className="error-msg">{error}</div>}

          <button 
            type="submit" 
            className="btn btn-primary btn-block btn-large"
            disabled={loading || !isConnected}
          >
            {loading ? 'Ucitavanje...' : isRegister ? 'Registruj se' : 'Prijavi se'}
          </button>
        </form>

        <div className="login-switch">
          {isRegister ? (
            <p>Vec imate nalog? <button onClick={() => setIsRegister(false)}>Prijavite se</button></p>
          ) : (
            <p>Nemate nalog? <button onClick={() => setIsRegister(true)}>Registrujte se</button></p>
          )}
        </div>
      </div>
    </div>
  );
};

export default Login;

