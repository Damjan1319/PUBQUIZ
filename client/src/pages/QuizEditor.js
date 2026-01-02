import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSocket } from '../context/SocketContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import './QuizEditor.css';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:3003';

const QuizEditor = () => {
  const { quizId } = useParams();
  const navigate = useNavigate();
  const { socket } = useSocket();
  const { t } = useLanguage();
  const toast = useToast();
  
  const [quiz, setQuiz] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showRoundModal, setShowRoundModal] = useState(false);
  const [editingRound, setEditingRound] = useState(null);
  const [uploading, setUploading] = useState(false);
  
  const [roundName, setRoundName] = useState('');
  const [questions, setQuestions] = useState([createEmptyQuestion()]);
  
  const fileInputRefs = useRef({});

  function createEmptyQuestion() {
    return { text: '', correctAnswers: [''], points: 10, timeLimit: 30, mediaType: null, mediaUrl: '', allowPartialScore: false };
  }

  useEffect(() => {
    if (socket) {
      socket.emit('get-quiz', { quizId }, (response) => {
        setLoading(false);
        if (response.success) setQuiz(response.quiz);
        else navigate('/dashboard');
      });
    }
  }, [socket, quizId, navigate]);

  const openAddRound = () => {
    setEditingRound(null);
    setRoundName('');
    setQuestions([createEmptyQuestion()]);
    setShowRoundModal(true);
  };

  const openEditRound = (round) => {
    setEditingRound(round);
    setRoundName(round.name);
    setQuestions(round.questions.map(q => ({
      ...q,
      correctAnswers: q.correctAnswers || [q.correctAnswer || ''],
      allowPartialScore: q.allowPartialScore || false
    })));
    setShowRoundModal(true);
  };

  const addQuestion = () => setQuestions([...questions, createEmptyQuestion()]);

  const updateQuestion = (index, field, value) => {
    const updated = [...questions];
    updated[index][field] = value;
    setQuestions(updated);
  };

  const updateAnswer = (qIndex, aIndex, value) => {
    const updated = [...questions];
    updated[qIndex].correctAnswers[aIndex] = value;
    setQuestions(updated);
  };

  const addAnswer = (qIndex) => {
    const updated = [...questions];
    updated[qIndex].correctAnswers.push('');
    setQuestions(updated);
  };

  const removeAnswer = (qIndex, aIndex) => {
    const updated = [...questions];
    if (updated[qIndex].correctAnswers.length > 1) {
      updated[qIndex].correctAnswers.splice(aIndex, 1);
      setQuestions(updated);
    }
  };

  const removeQuestion = (index) => {
    if (questions.length > 1) setQuestions(questions.filter((_, i) => i !== index));
  };

  const handleFileUpload = async (qIndex, file) => {
    if (!file) return;
    
    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch(`${API_URL}/upload`, { method: 'POST', body: formData });
      const data = await response.json();
      
      if (data.success) {
        const updated = [...questions];
        updated[qIndex].mediaUrl = `${API_URL}${data.url}`;
        updated[qIndex].mediaType = data.mediaType;
        setQuestions(updated);
        toast.success(t('success'));
      } else {
        toast.error(data.message || t('uploadError'));
      }
    } catch (err) {
      toast.error(t('uploadError'));
    }
    
    setUploading(false);
  };

  const removeMedia = (qIndex) => {
    const updated = [...questions];
    updated[qIndex].mediaUrl = '';
    updated[qIndex].mediaType = null;
    setQuestions(updated);
  };

  const triggerFileInput = (qIndex) => {
    if (fileInputRefs.current[qIndex]) fileInputRefs.current[qIndex].click();
  };

  const handleSaveRound = () => {
    if (!roundName.trim()) {
      toast.error(t('enterRoundName'));
      return;
    }

    const validQuestions = questions.filter(q => 
      q.text.trim() && q.correctAnswers.some(a => a.trim())
    ).map(q => ({ ...q, correctAnswers: q.correctAnswers.filter(a => a.trim()) }));

    if (validQuestions.length === 0) {
      toast.error(t('addAtLeastOneQuestion'));
      return;
    }

    const roundData = { name: roundName, questions: validQuestions };

    if (editingRound) {
      socket.emit('update-round', { quizId, roundId: editingRound.id, roundData }, (response) => {
        if (response.success) {
          setQuiz(prev => ({
            ...prev,
            rounds: prev.rounds.map(r => r.id === editingRound.id ? { ...r, ...roundData, questions: validQuestions } : r)
          }));
          setShowRoundModal(false);
          toast.success(t('saved'));
        }
      });
    } else {
      socket.emit('add-round', { quizId, roundData }, (response) => {
        if (response.success) {
          setQuiz(prev => ({ ...prev, rounds: [...(prev.rounds || []), response.round] }));
          setShowRoundModal(false);
          toast.success(t('saved'));
        }
      });
    }
  };

  const handleDeleteRound = (roundId) => {
    if (window.confirm(t('delete') + '?')) {
      socket.emit('delete-round', { quizId, roundId }, () => {
        setQuiz(prev => ({ ...prev, rounds: prev.rounds.filter(r => r.id !== roundId) }));
        toast.success(t('deleted'));
      });
    }
  };

  if (loading) return <div className="editor-loading"><div className="spinner"></div></div>;
  if (!quiz) return null;

  return (
    <div className="quiz-editor">
      <header className="editor-header">
        <div className="header-left">
          <button className="btn btn-ghost" onClick={() => navigate('/dashboard')}>← {t('back')}</button>
          <div className="quiz-info">
            <h1>{quiz.name}</h1>
            <span className="quiz-code">{quiz.code}</span>
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => navigate(`/live/${quizId}`)}>
          {t('startQuiz')}
        </button>
      </header>

      <main className="editor-main">
        <div className="rounds-header">
          <h2>{t('roundsTitle')} ({quiz.rounds?.length || 0})</h2>
          <button className="btn btn-secondary" onClick={openAddRound}>+ {t('addRound')}</button>
        </div>

        {quiz.rounds?.length > 0 ? (
          <div className="rounds-list">
            {quiz.rounds.map((round, index) => (
              <div key={round.id} className="round-block">
                <div className="round-block-header">
                  <div className="round-title">
                    <span className="round-num">R{index + 1}</span>
                    <h3>{round.name}</h3>
                    <span className="round-count">{round.questions?.length || 0} {t('questions')}</span>
                  </div>
                  <div className="round-btns">
                    <button className="btn btn-ghost btn-sm" onClick={() => openEditRound(round)}>✏️ {t('edit')}</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => handleDeleteRound(round.id)}>🗑️ {t('delete')}</button>
                  </div>
                </div>
                
                <div className="questions-preview">
                  {round.questions?.map((q, qi) => (
                    <div key={q.id || qi} className="q-preview">
                      <span className="q-num">{qi + 1}.</span>
                      <span className="q-text">{q.text}</span>
                      {q.mediaType && <span className="q-media">{q.mediaType === 'image' ? '🖼️' : q.mediaType === 'video' ? '🎬' : '🔊'}</span>}
                      <span className="q-pts">{q.points}b</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-rounds"><p>{t('noRounds')}</p></div>
        )}
      </main>

      {/* Round Modal */}
      {showRoundModal && (
        <div className="modal-backdrop" onClick={() => setShowRoundModal(false)}>
          <div className="modal modal-lg" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <h2>{editingRound ? t('editRound') : t('newRound')}</h2>
              <button className="close-btn" onClick={() => setShowRoundModal(false)}>×</button>
            </div>
            
            <div className="modal-body">
              <div className="input-group">
                <label>{t('roundName')}</label>
                <input type="text" className="input" placeholder="..." value={roundName} onChange={(e) => setRoundName(e.target.value)} />
              </div>

              <div className="questions-editor">
                <div className="editor-title">
                  <h4>{t('questions')} ({questions.length})</h4>
                  <button className="btn btn-secondary btn-sm" onClick={addQuestion}>+ {t('addQuestion')}</button>
                </div>

                <div className="questions-list">
                  {questions.map((q, qIndex) => (
                    <div key={qIndex} className="q-edit-card">
                      <div className="q-edit-header">
                        <span className="q-num-badge">{qIndex + 1}</span>
                        {questions.length > 1 && <button className="remove-q-btn" onClick={() => removeQuestion(qIndex)}>×</button>}
                      </div>

                      <div className="q-edit-body">
                        <div className="media-section">
                          <label>{t('media')}</label>
                          {q.mediaUrl ? (
                            <div className="media-preview">
                              {q.mediaType === 'image' && <img src={q.mediaUrl} alt="Preview" />}
                              {q.mediaType === 'video' && <video src={q.mediaUrl} controls />}
                              {q.mediaType === 'audio' && <audio src={q.mediaUrl} controls />}
                              <button className="remove-media-btn" onClick={() => removeMedia(qIndex)}>🗑️ {t('removeMedia')}</button>
                            </div>
                          ) : (
                            <div className="upload-area" onClick={() => triggerFileInput(qIndex)}>
                              <input
                                type="file"
                                ref={el => fileInputRefs.current[qIndex] = el}
                                onChange={(e) => handleFileUpload(qIndex, e.target.files[0])}
                                accept="image/*,video/*,audio/*"
                                style={{ display: 'none' }}
                              />
                              {uploading ? (
                                <div className="uploading"><div className="spinner"></div><span>{t('loading')}</span></div>
                              ) : (
                                <><span className="upload-icon">📁</span><span>{t('uploadMedia')}</span></>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="input-group">
                          <label>{t('questionText')}</label>
                          <textarea className="input" placeholder="..." value={q.text} onChange={(e) => updateQuestion(qIndex, 'text', e.target.value)} rows={2} />
                        </div>

                        <div className="answers-section">
                          <label>{t('correctAnswers')}</label>
                          {q.correctAnswers.map((ans, aIndex) => (
                            <div key={aIndex} className="answer-row">
                              <input type="text" className="input" placeholder={`${aIndex + 1}`} value={ans} onChange={(e) => updateAnswer(qIndex, aIndex, e.target.value)} />
                              {q.correctAnswers.length > 1 && <button className="remove-ans-btn" onClick={() => removeAnswer(qIndex, aIndex)}>×</button>}
                            </div>
                          ))}
                          <button className="add-ans-btn" onClick={() => addAnswer(qIndex)}>+ {t('alternativeAnswer')}</button>
                        </div>

                        <div className="q-settings">
                          <div className="setting">
                            <label>{t('points')}</label>
                            <input type="number" className="input" value={q.points} onChange={(e) => updateQuestion(qIndex, 'points', parseInt(e.target.value) || 10)} />
                          </div>
                          <div className="setting">
                            <label>{t('timeSeconds')}</label>
                            <input type="number" className="input" value={q.timeLimit} onChange={(e) => updateQuestion(qIndex, 'timeLimit', parseInt(e.target.value) || 30)} />
                          </div>
                        </div>
                        
                        {/* Partial scoring - only show if multiple answers */}
                        {q.correctAnswers.length > 1 && (
                          <div className="partial-score-option">
                            <label className="checkbox-label">
                              <input 
                                type="checkbox" 
                                checked={q.allowPartialScore || false}
                                onChange={(e) => updateQuestion(qIndex, 'allowPartialScore', e.target.checked)}
                              />
                              <span className="checkmark"></span>
                              <span className="checkbox-text">{t('allowPartialScore')}</span>
                            </label>
                            <small className="hint">{t('partialScoreHint')}</small>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="modal-foot">
              <button className="btn btn-secondary" onClick={() => setShowRoundModal(false)}>{t('cancel')}</button>
              <button className="btn btn-primary" onClick={handleSaveRound} disabled={uploading}>{t('save')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default QuizEditor;
