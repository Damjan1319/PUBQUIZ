require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const db = require('./database');

const app = express();

// Environment config
const PORT = process.env.PORT || 3003;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3006';
const NODE_ENV = process.env.NODE_ENV || 'development';

// CORS configuration
app.use(cors({
  origin: NODE_ENV === 'production' ? FRONTEND_URL : '*',
  credentials: true
}));
app.use(express.json());

// Create uploads folder
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Serve uploaded files
app.use('/uploads', express.static(UPLOADS_DIR));

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const filename = `${uuidv4()}${ext}`;
    cb(null, filename);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB max
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'image/jpeg', 'image/png', 'image/gif', 'image/webp',
      'video/mp4', 'video/webm', 'video/quicktime',
      'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp3'
    ];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Tip fajla nije dozvoljen'), false);
    }
  }
});

// Upload endpoint
app.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Nema fajla' });
  }
  
  const fileUrl = `/uploads/${req.file.filename}`;
  let mediaType = 'image';
  
  if (req.file.mimetype.startsWith('video/')) {
    mediaType = 'video';
  } else if (req.file.mimetype.startsWith('audio/')) {
    mediaType = 'audio';
  }
  
  res.json({
    success: true,
    url: fileUrl,
    mediaType,
    filename: req.file.filename
  });
});

// Delete file endpoint
app.delete('/upload/:filename', (req, res) => {
  const filepath = path.join(UPLOADS_DIR, req.params.filename);
  if (fs.existsSync(filepath)) {
    fs.unlinkSync(filepath);
  }
  res.json({ success: true });
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: NODE_ENV === 'production' 
      ? FRONTEND_URL 
      : ["http://localhost:3006", "http://localhost:3000"],
    methods: ["GET", "POST"],
    credentials: true
  }
});

// Active quiz sessions
const activeSessions = new Map();

class QuizSession {
  constructor(quizData, organizerSocketId) {
    this.quiz = quizData;
    this.organizerSocketId = organizerSocketId;
    this.teams = new Map();
    this.currentRoundIndex = -1;
    this.currentQuestionIndex = -1;
    this.status = 'waiting';
    this.questionTimer = null;
    this.timeRemaining = 0;
    this.questionAnswers = new Map();
    this.roundScores = new Map(); // Track scores per round per team
  }

  addTeam(teamId, teamName, socketId) {
    this.teams.set(teamId, { id: teamId, name: teamName, socketId, score: 0 });
    // Initialize round scores for this team
    this.roundScores.set(teamId, {});
  }
  
  // Add points to team's round score
  addRoundScore(teamId, roundIndex, points) {
    const teamRoundScores = this.roundScores.get(teamId) || {};
    teamRoundScores[roundIndex] = (teamRoundScores[roundIndex] || 0) + points;
    this.roundScores.set(teamId, teamRoundScores);
  }
  
  // Get team's score for a specific round
  getTeamRoundScore(teamId, roundIndex) {
    const teamRoundScores = this.roundScores.get(teamId) || {};
    return teamRoundScores[roundIndex] || 0;
  }

  getCurrentRound() {
    return this.currentRoundIndex >= 0 ? this.quiz.rounds[this.currentRoundIndex] : null;
  }

  getCurrentQuestion() {
    const round = this.getCurrentRound();
    return (round && this.currentQuestionIndex >= 0) ? round.questions[this.currentQuestionIndex] : null;
  }

  checkAnswer(answer) {
    const question = this.getCurrentQuestion();
    if (!question) return { isCorrect: false, matchedCount: 0, totalRequired: 0 };
    
    const correctAnswers = question.correctAnswers || [];
    const totalRequired = correctAnswers.length;
    
    // Handle both array of answers and single string (backwards compatible)
    let userAnswers;
    if (Array.isArray(answer)) {
      userAnswers = answer.map(a => a.toLowerCase().trim()).filter(a => a.length > 0);
    } else {
      // Fallback: split by comma, semicolon, or "i"/"and" for single string input
      userAnswers = answer
        .split(/[,;]|\s+i\s+|\s+and\s+/i)
        .map(a => a.toLowerCase().trim())
        .filter(a => a.length > 0);
    }
    
    // Count how many correct answers the user got
    let matchedCount = 0;
    correctAnswers.forEach(correct => {
      const normCorrect = correct.toLowerCase().trim();
      if (userAnswers.some(ua => ua === normCorrect)) {
        matchedCount++;
      }
    });
    
    const isCorrect = matchedCount === totalRequired && totalRequired > 0;
    
    return { isCorrect, matchedCount, totalRequired };
  }

  submitAnswer(teamId, answer) {
    if (this.timeRemaining <= 0) return { success: false, message: 'Vreme je isteklo!' };
    if (this.questionAnswers.has(teamId)) return { success: false, message: 'Vec ste odgovorili!' };

    const { isCorrect, matchedCount, totalRequired } = this.checkAnswer(answer);
    const question = this.getCurrentQuestion();
    const team = this.teams.get(teamId);
    
    // Calculate points
    let earnedPoints = 0;
    if (isCorrect) {
      // Full points for all correct
      earnedPoints = question.points;
    } else if (question.allowPartialScore && matchedCount > 0 && totalRequired > 1) {
      // Partial points: proportional to how many they got right
      earnedPoints = Math.round((matchedCount / totalRequired) * question.points * 10) / 10;
    }
    
    const isPartial = !isCorrect && earnedPoints > 0;
    
    this.questionAnswers.set(teamId, { 
      answer, 
      isCorrect, 
      isPartial,
      matchedCount,
      totalRequired,
      earnedPoints,
      timestamp: Date.now() 
    });
    
    if (team) {
      team.score += earnedPoints;
      // Also track round-specific score
      this.addRoundScore(teamId, this.currentRoundIndex, earnedPoints);
    }

    return { success: true, isCorrect, isPartial, earnedPoints, matchedCount, totalRequired };
  }

  getScoreboard() {
    return Array.from(this.teams.values())
      .map(t => ({ 
        id: t.id, 
        name: t.name, 
        score: t.score,
        roundScores: this.roundScores.get(t.id) || {}
      }))
      .sort((a, b) => b.score - a.score);
  }
  
  // Get detailed scoreboard with round names
  getDetailedScoreboard() {
    const rounds = this.quiz.rounds || [];
    return Array.from(this.teams.values())
      .map(t => {
        const teamRoundScores = this.roundScores.get(t.id) || {};
        const roundDetails = rounds.map((round, idx) => ({
          roundName: round.name,
          roundIndex: idx,
          score: teamRoundScores[idx] || 0
        }));
        return { 
          id: t.id, 
          name: t.name, 
          totalScore: t.score,
          rounds: roundDetails
        };
      })
      .sort((a, b) => b.totalScore - a.totalScore);
  }

  getAnswersForQuestion() {
    const answers = [];
    this.teams.forEach((team, teamId) => {
      const ans = this.questionAnswers.get(teamId);
      // Format answer for display (join array if needed)
      let displayAnswer = 'Bez odgovora';
      if (ans) {
        displayAnswer = Array.isArray(ans.answer) 
          ? ans.answer.filter(a => a).join(', ') 
          : ans.answer;
      }
      answers.push({
        teamName: team.name,
        answer: displayAnswer,
        isCorrect: ans ? ans.isCorrect : false,
        isPartial: ans ? ans.isPartial : false,
        earnedPoints: ans ? ans.earnedPoints : 0,
        matchedCount: ans ? ans.matchedCount : 0,
        totalRequired: ans ? ans.totalRequired : 0
      });
    });
    return answers;
  }
}

// Socket handlers
io.on('connection', (socket) => {
  console.log('Povezan:', socket.id);

  // AUTH
  socket.on('register', ({ username, password }, cb) => cb(db.createUser(username, password)));
  socket.on('login', ({ username, password }, cb) => cb(db.loginUser(username, password)));

  // QUIZ MANAGEMENT
  socket.on('get-my-quizzes', ({ userId }, cb) => cb({ success: true, quizzes: db.getQuizzesByUser(userId) }));
  socket.on('create-quiz', ({ userId, name, language }, cb) => cb({ success: true, quiz: db.createQuiz(userId, name, language || 'sr') }));
  socket.on('get-quiz', ({ quizId }, cb) => {
    const quiz = db.getQuizById(quizId);
    cb(quiz ? { success: true, quiz } : { success: false, message: 'Kviz nije pronadjen' });
  });
  socket.on('update-quiz-language', ({ quizId, language }, cb) => {
    const quiz = db.updateQuiz(quizId, { language });
    cb(quiz ? { success: true } : { success: false });
  });
  socket.on('delete-quiz', ({ quizId }, cb) => { db.deleteQuiz(quizId); cb({ success: true }); });

  // Update quiz language
  socket.on('update-quiz-language', ({ quizId, language }, cb) => {
    const quiz = db.updateQuiz(quizId, { language });
    if (quiz) {
      // Also update active session if exists
      const session = activeSessions.get(quiz.code);
      if (session) {
        session.quiz.language = language;
        io.to(`quiz-${quiz.code}`).emit('language-changed', { language });
      }
      cb({ success: true });
    } else {
      cb({ success: false });
    }
  });

  // ROUNDS
  socket.on('add-round', ({ quizId, roundData }, cb) => {
    const round = db.addRound(quizId, roundData);
    cb(round ? { success: true, round } : { success: false });
  });
  socket.on('update-round', ({ quizId, roundId, roundData }, cb) => {
    const round = db.updateRound(quizId, roundId, roundData);
    cb(round ? { success: true, round } : { success: false });
  });
  socket.on('delete-round', ({ quizId, roundId }, cb) => { db.deleteRound(quizId, roundId); cb({ success: true }); });

  // LIVE SESSION
  socket.on('start-quiz-session', ({ quizId }, cb) => {
    const quiz = db.getQuizById(quizId);
    if (!quiz) return cb({ success: false, message: 'Kviz nije pronadjen' });

    if (activeSessions.has(quiz.code)) {
      const existing = activeSessions.get(quiz.code);
      existing.organizerSocketId = socket.id;
      socket.join(`quiz-${quiz.code}`);
      socket.join(`organizer-${quiz.code}`);
      return cb({ 
        success: true, 
        session: {
          code: quiz.code, quiz, teams: existing.getScoreboard(),
          currentRoundIndex: existing.currentRoundIndex,
          currentQuestionIndex: existing.currentQuestionIndex
        }
      });
    }

    const session = new QuizSession(quiz, socket.id);
    activeSessions.set(quiz.code, session);
    socket.join(`quiz-${quiz.code}`);
    socket.join(`organizer-${quiz.code}`);
    
    cb({ success: true, session: { code: quiz.code, quiz, teams: [], currentRoundIndex: -1, currentQuestionIndex: -1, language: quiz.language || 'sr' }});
  });

  socket.on('end-quiz-session', ({ code }, cb) => {
    const session = activeSessions.get(code);
    if (session) {
      if (session.questionTimer) clearInterval(session.questionTimer);
      // Send detailed scoreboard with round breakdown
      io.to(`quiz-${code}`).emit('quiz-ended', { 
        finalScoreboard: session.getScoreboard(),
        detailedScoreboard: session.getDetailedScoreboard(),
        rounds: session.quiz.rounds?.map(r => r.name) || []
      });
      activeSessions.delete(code);
    }
    cb({ success: true });
  });

  // TEAM JOIN
  socket.on('join-quiz', ({ quizCode, teamName }, cb) => {
    const session = activeSessions.get(quizCode.toUpperCase());
    if (!session) return cb({ success: false, message: 'Kviz nije aktivan.' });

    const teamId = uuidv4();
    session.addTeam(teamId, teamName, socket.id);
    socket.join(`quiz-${quizCode}`);
    socket.join(`team-${teamId}`);

    io.to(`organizer-${quizCode}`).emit('team-joined', { teamId, teamName, scoreboard: session.getScoreboard() });
    cb({ success: true, teamId, quizName: session.quiz.name, language: session.quiz.language || 'sr', currentRoundIndex: session.currentRoundIndex, currentQuestionIndex: session.currentQuestionIndex });
  });

  // ROUND CONTROL
  socket.on('start-round', ({ code, roundIndex }, cb) => {
    const session = activeSessions.get(code);
    if (!session) return cb({ success: false });

    session.currentRoundIndex = roundIndex;
    session.currentQuestionIndex = -1;
    session.status = 'round-active';

    const round = session.quiz.rounds[roundIndex];
    io.to(`quiz-${code}`).emit('round-started', { roundIndex, roundName: round.name, questionsCount: round.questions.length });
    cb({ success: true });
  });

  // QUESTION CONTROL
  socket.on('start-question', ({ code, questionIndex }, cb) => {
    const session = activeSessions.get(code);
    if (!session) return cb({ success: false });

    session.currentQuestionIndex = questionIndex;
    session.status = 'question-active';
    session.questionAnswers.clear();

    const question = session.getCurrentQuestion();
    if (!question) return cb({ success: false });

    if (session.questionTimer) clearInterval(session.questionTimer);
    session.timeRemaining = question.timeLimit;

    io.to(`quiz-${code}`).emit('question-started', {
      questionIndex,
      questionText: question.text,
      points: question.points,
      timeLimit: question.timeLimit,
      totalQuestions: session.getCurrentRound().questions.length,
      mediaType: question.mediaType,
      mediaUrl: question.mediaUrl,
      requiredAnswers: question.correctAnswers?.length || 1,
      allowPartialScore: question.allowPartialScore || false
    });

    session.questionTimer = setInterval(() => {
      session.timeRemaining--;
      io.to(`quiz-${code}`).emit('timer-update', { timeRemaining: session.timeRemaining });

      if (session.timeRemaining <= 0) {
        clearInterval(session.questionTimer);
        session.questionTimer = null;
        session.status = 'round-active';

        io.to(`quiz-${code}`).emit('question-ended', {
          correctAnswers: question.correctAnswers,
          answers: session.getAnswersForQuestion(),
          scoreboard: session.getScoreboard()
        });
      }
    }, 1000);

    cb({ success: true });
  });

  // ANSWER
  socket.on('submit-answer', ({ code, teamId, answer }, cb) => {
    const session = activeSessions.get(code);
    if (!session) return cb({ success: false, message: 'Sesija ne postoji' });

    const result = session.submitAnswer(teamId, answer);
    if (result.success) {
      io.to(`organizer-${code}`).emit('answer-received', { teamId, teamName: session.teams.get(teamId)?.name });
    }
    cb(result);
  });

  socket.on('disconnect', () => console.log('Disconnected:', socket.id));
});

server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📡 Mode: ${NODE_ENV}`);
  if (NODE_ENV === 'production') {
    console.log(`🌐 Frontend URL: ${FRONTEND_URL}`);
  }
});
