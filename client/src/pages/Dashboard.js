import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSocket } from '../context/SocketContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { languageNames } from '../translations';
import './Dashboard.css';

const Dashboard = ({ user, onLogout }) => {
  const navigate = useNavigate();
  const { socket } = useSocket();
  const { t, language, setLanguage } = useLanguage();
  const toast = useToast();
  
  const [quizzes, setQuizzes] = useState([]);
  const [showNewQuiz, setShowNewQuiz] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [newQuizName, setNewQuizName] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (socket && user) {
      socket.emit('get-my-quizzes', { userId: user.id }, (response) => {
        setLoading(false);
        if (response.success) setQuizzes(response.quizzes);
      });
    }
  }, [socket, user]);

  const handleCreateQuiz = () => {
    if (!newQuizName.trim()) {
      toast.error(t('fillAllFields'));
      return;
    }

    socket.emit('create-quiz', { userId: user.id, name: newQuizName, language }, (response) => {
      if (response.success) {
        setQuizzes([...quizzes, response.quiz]);
        setNewQuizName('');
        setShowNewQuiz(false);
        toast.success(t('saved'));
        navigate(`/quiz/${response.quiz.id}`);
      }
    });
  };

  const handleDeleteQuiz = (quizId) => {
    if (window.confirm(t('delete') + '?')) {
      socket.emit('delete-quiz', { quizId }, () => {
        setQuizzes(quizzes.filter(q => q.id !== quizId));
        toast.success(t('deleted'));
      });
    }
  };

  return (
    <div className="dashboard-page">
      <header className="dash-top">
        <div className="dash-brand">
          <span>🍺</span>
          <h1>PUB QUIZ</h1>
        </div>
        <div className="dash-user">
          <span className="user-name">{user.username}</span>
          <button className="btn btn-ghost" onClick={() => setShowSettings(true)}>⚙️</button>
          <button className="btn btn-ghost" onClick={onLogout}>{t('logout')}</button>
        </div>
      </header>

      <main className="dash-body">
        <div className="dash-title-row">
          <h2>{t('myQuizzes')}</h2>
          <button className="btn btn-primary" onClick={() => setShowNewQuiz(true)}>
            + {t('newQuiz')}
          </button>
        </div>

        {loading ? (
          <div className="loading-state"><div className="spinner"></div></div>
        ) : quizzes.length === 0 ? (
          <div className="empty-quizzes">
            <p>{t('noQuizzes')}</p>
            <button className="btn btn-primary" onClick={() => setShowNewQuiz(true)}>
              {t('createFirst')}
            </button>
          </div>
        ) : (
          <div className="quizzes-grid">
            {quizzes.map(quiz => (
              <div key={quiz.id} className="quiz-card">
                <div className="quiz-card-top">
                  <span className="quiz-code">{quiz.code}</span>
                  <button className="delete-btn" onClick={() => handleDeleteQuiz(quiz.id)} title={t('delete')}>
                    🗑️
                  </button>
                </div>
                <h3>{quiz.name}</h3>
                <p className="quiz-meta">{quiz.rounds?.length || 0} {t('rounds')}</p>
                <div className="quiz-actions">
                  <button className="btn btn-secondary btn-sm" onClick={() => navigate(`/quiz/${quiz.id}`)}>
                    {t('edit')}
                  </button>
                  <button className="btn btn-primary btn-sm" onClick={() => navigate(`/live/${quiz.id}`)}>
                    {t('startQuiz')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* New Quiz Modal */}
      {showNewQuiz && (
        <div className="modal-backdrop" onClick={() => setShowNewQuiz(false)}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <h2>{t('newQuiz')}</h2>
              <button className="close-btn" onClick={() => setShowNewQuiz(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="input-group">
                <label>{t('quizName')}</label>
                <input
                  type="text"
                  className="input"
                  placeholder="..."
                  value={newQuizName}
                  onChange={(e) => setNewQuizName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreateQuiz()}
                  autoFocus
                />
              </div>
            </div>
            <div className="modal-foot">
              <button className="btn btn-secondary" onClick={() => setShowNewQuiz(false)}>{t('cancel')}</button>
              <button className="btn btn-primary" onClick={handleCreateQuiz}>{t('createQuiz')}</button>
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {showSettings && (
        <div className="modal-backdrop" onClick={() => setShowSettings(false)}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <h2>{t('settings')}</h2>
              <button className="close-btn" onClick={() => setShowSettings(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="input-group">
                <label>{t('language')}</label>
                <div className="language-options">
                  {Object.entries(languageNames).map(([code, name]) => (
                    <button
                      key={code}
                      className={`lang-btn ${language === code ? 'active' : ''}`}
                      onClick={() => {
                        setLanguage(code);
                        toast.success(name);
                      }}
                    >
                      <span className="lang-flag">
                        {code === 'sr' && '🇷🇸'}
                        {code === 'en' && '🇬🇧'}
                        {code === 'de' && '🇩🇪'}
                      </span>
                      <span>{name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="modal-foot">
              <button className="btn btn-primary" onClick={() => setShowSettings(false)}>{t('close')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
