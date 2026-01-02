import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { SocketProvider } from './context/SocketContext';
import { LanguageProvider } from './context/LanguageContext';
import { ToastProvider } from './context/ToastContext';
import Home from './pages/Home';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import QuizEditor from './pages/QuizEditor';
import LiveQuiz from './pages/LiveQuiz';
import TeamView from './pages/TeamView';

function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('pubquiz_user');
    return saved ? JSON.parse(saved) : null;
  });

  useEffect(() => {
    if (user) {
      localStorage.setItem('pubquiz_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('pubquiz_user');
    }
  }, [user]);

  const handleLogout = () => setUser(null);

  return (
    <LanguageProvider>
      <ToastProvider>
        <SocketProvider>
          <div className="app">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={user ? <Navigate to="/dashboard" /> : <Login setUser={setUser} />} />
              <Route path="/dashboard" element={user ? <Dashboard user={user} onLogout={handleLogout} /> : <Navigate to="/login" />} />
              <Route path="/quiz/:quizId" element={user ? <QuizEditor user={user} /> : <Navigate to="/login" />} />
              <Route path="/live/:quizId" element={user ? <LiveQuiz user={user} /> : <Navigate to="/login" />} />
              <Route path="/play" element={<TeamView />} />
              <Route path="/play/:code" element={<TeamView />} />
            </Routes>
          </div>
        </SocketProvider>
      </ToastProvider>
    </LanguageProvider>
  );
}

export default App;
