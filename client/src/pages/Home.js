import React from 'react';
import { useNavigate } from 'react-router-dom';
import './Home.css';

const Home = () => {
  const navigate = useNavigate();

  return (
    <div className="home">
      <div className="home-content">
        <header className="home-header fade-in">
          <div className="logo">
            <span className="logo-icon">🍺</span>
            <h1>PUB <span>QUIZ</span></h1>
          </div>
          <p className="tagline">Testiraj znanje sa ekipom</p>
        </header>

        <div className="mode-selection slide-up">
          <h2>Izaberi ulogu</h2>
          <div className="mode-buttons">
            <button className="mode-btn" onClick={() => navigate('/login')}>
              <span className="mode-icon">🎙️</span>
              <span className="mode-title">Voditelj</span>
              <span className="mode-desc">Kreiraj i vodi kviz</span>
            </button>
            
            <button className="mode-btn" onClick={() => navigate('/play')}>
              <span className="mode-icon">👥</span>
              <span className="mode-title">Igrac</span>
              <span className="mode-desc">Pridruzi se kvizu</span>
            </button>
          </div>
        </div>

        <footer className="home-footer">
          <p>Quiz night, done right</p>
        </footer>
      </div>
    </div>
  );
};

export default Home;
