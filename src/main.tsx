import { Devvit, useState, useInterval } from '@devvit/public-api';

Devvit.configure({
  redditAPI: true,
  redis: true,
});

// ============ 200 SUBREDDITS BY DIFFICULTY ============
const SUBREDDITS = {
  easy: [
    // Very distinct categories - hard to confuse
    'gaming', 'cooking', 'fitness', 'gardening', 'woodworking',
    'programming', 'photography', 'music', 'movies', 'books',
    'science', 'history', 'space', 'nature', 'technology',
    'art', 'food', 'travel', 'sports', 'fashion',
    'cars', 'motorcycles', 'bicycling', 'running', 'swimming',
    'yoga', 'meditation', 'camping', 'hiking', 'fishing',
    'hunting', 'archery', 'chess', 'poker', 'boardgames',
    'anime', 'manga', 'comics', 'cosplay', 'tattoos',
    'makeup', 'skincare', 'haircare', 'nails', 'jewelry',
    'watches', 'sneakers', 'streetwear', 'mensfashion', 'womensfashion',
  ],
  medium: [
    // Similar but distinguishable
    'pics', 'images', 'photographs', 'itookapicture', 'photocritique',
    'funny', 'humor', 'jokes', 'comedy', 'standupcomedy',
    'aww', 'cute', 'eyebleach', 'animalsbeingderps', 'animalsbeingbros',
    'news', 'worldnews', 'politics', 'geopolitics', 'neutralnews',
    'askreddit', 'nostupidquestions', 'explainlikeimfive', 'outoftheloop', 'answers',
    'todayilearned', 'interestingasfuck', 'damnthatsinteresting', 'beamazed', 'woahdude',
    'mildlyinteresting', 'mildlyinfuriating', 'mildlysatisfying', 'oddlysatisfying', 'oddlyterrifying',
    'unexpected', 'maybemaybemaybe', 'nonononoyes', 'yesyesyesno', 'whatcouldgowrong',
    'nextfuckinglevel', 'toptalent', 'humansaremetal', 'iamactuallyverybadass', 'madlads',
    'showerthoughts', 'deepthoughts', 'philosophy', 'stoicism', 'existentialism',
  ],
  hard: [
    // Very similar subreddits - easy to confuse
    'cats', 'cat', 'kittens', 'kitty', 'catsstandingup',
    'dogs', 'dog', 'puppies', 'dogpictures', 'rarepuppers',
    'memes', 'dankmemes', 'meme', 'adviceanimals', 'wholesomememes',
    'me_irl', 'meirl', 'absolutelynotmeirl', 'toomeirlformeirl', 'bikinibottomtwitter',
    'gaming', 'games', 'pcgaming', 'truegaming', 'patientgamers',
    'movies', 'film', 'cinema', 'flicks', 'truefilm',
    'television', 'tv', 'tvshows', 'netflixbestof', 'televisionsuggestions',
    'music', 'listentothis', 'newmusic', 'indieheads', 'hiphopheads',
    'food', 'foodporn', 'eatsandwiches', 'tonightsdinner', 'cooking',
    'earthporn', 'natureporn', 'skyporn', 'waterporn', 'spaceporn',
    'pics', 'nocontextpics', 'pic', 'images', 'photographs',
    'oldschoolcool', 'thewaywewere', 'historyporn', 'colorizedhistory', 'vintagephotos',
    'streetwear', 'malefashionadvice', 'femalefashionadvice', 'sneakers', 'rawdenim',
    'art', 'artporn', 'museum', 'contemporaryart', 'modernart',
    'science', 'askscience', 'everythingscience', 'sciences', 'hardscience',
  ],
  // All combined for endless mode
  all: [] as string[],
};

// Combine all for endless
SUBREDDITS.all = [...SUBREDDITS.easy, ...SUBREDDITS.medium, ...SUBREDDITS.hard];

// Remove duplicates
SUBREDDITS.all = [...new Set(SUBREDDITS.all)];

function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function generateOptions(correct: string, pool: string[]): string[] {
  const wrong = pool.filter(s => s !== correct);
  const selected = shuffleArray(wrong).slice(0, 3);
  return shuffleArray([correct, ...selected]);
}

// Get today's date string for daily challenge
function getTodayString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

// Seeded random for daily challenge (same posts for everyone)
function seededRandom(seed: number): () => number {
  return () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
}

function getDailySeed(): number {
  const today = getTodayString();
  let hash = 0;
  for (let i = 0; i < today.length; i++) {
    hash = ((hash << 5) - hash) + today.charCodeAt(i);
    hash = hash & hash;
  }
  return Math.abs(hash);
}

Devvit.addCustomPostType({
  name: 'SubredditGuessr',
  description: 'Guess which subreddit a post came from!',
  height: 'tall',
  render: (context) => {
    // Game state
    const [gameJSON, setGameJSON] = useState(JSON.stringify({
      screen: 'menu',
      mode: 'daily', // daily, endless, timed
      difficulty: 'medium', // easy, medium, hard
      score: 0,
      streak: 0,
      bestStreak: 0,
      round: 0,
      maxRounds: 10,
      postTitle: '',
      postAuthor: '',
      postUpvotes: 0,
      correctSub: '',
      options: [] as string[],
      selectedAnswer: '',
      isCorrect: null as boolean | null,
      dailyHighScore: 0,
      endlessHighScore: 0,
      timedHighScore: 0,
      dailyPlayed: false,
      dailyDate: '',
      timeLeft: 60,
      timerActive: false,
    }));

    const game = JSON.parse(gameJSON);
    const updateGame = (updates: Partial<typeof game>) => {
      setGameJSON(JSON.stringify({ ...game, ...updates }));
    };

    // Username
    const [username] = useState(async () => {
      if (!context.userId) return 'Anonymous';
      const user = await context.reddit.getUserById(context.userId);
      return user?.username || 'Anonymous';
    });

    // Load saved data
    const [_loaded] = useState(async () => {
      const userId = context.userId ?? 'anonymous';
      const today = getTodayString();
      
      const [daily, endless, timed, playedDate] = await Promise.all([
        context.redis.get(`guessr:daily:${userId}`),
        context.redis.get(`guessr:endless:${userId}`),
        context.redis.get(`guessr:timed:${userId}`),
        context.redis.get(`guessr:dailydate:${userId}`),
      ]);
      
      const currentGame = JSON.parse(gameJSON);
      currentGame.dailyHighScore = daily ? parseInt(daily, 10) : 0;
      currentGame.endlessHighScore = endless ? parseInt(endless, 10) : 0;
      currentGame.timedHighScore = timed ? parseInt(timed, 10) : 0;
      currentGame.dailyPlayed = playedDate === today;
      currentGame.dailyDate = today;
      setGameJSON(JSON.stringify(currentGame));
      return true;
    });

    // Get subreddit pool based on difficulty
    const getSubredditPool = (difficulty: string): string[] => {
      if (difficulty === 'easy') return SUBREDDITS.easy;
      if (difficulty === 'hard') return SUBREDDITS.hard;
      return SUBREDDITS.medium;
    };

    // Fetch post for a given subreddit
    const fetchPost = async (subreddit: string) => {
      try {
        const posts = await context.reddit.getHotPosts({
          subredditName: subreddit,
          limit: 50,
        }).all();

        const valid = posts.filter(p => p.title && p.title.length > 15 && p.title.length < 200);
        if (valid.length === 0) return null;
        
        const post = valid[Math.floor(Math.random() * valid.length)];
        return {
          title: post.title,
          author: post.authorName ?? 'unknown',
          upvotes: post.score,
        };
      } catch {
        return null;
      }
    };

    // Start game
    const startGame = async (mode: string, difficulty: string) => {
      const pool = getSubredditPool(difficulty);
      const randomSub = pool[Math.floor(Math.random() * pool.length)];
      
      const post = await fetchPost(randomSub);
      if (!post) {
        context.ui.showToast('Error loading, try again!');
        return;
      }

      updateGame({
        screen: 'playing',
        mode,
        difficulty,
        score: 0,
        streak: 0,
        bestStreak: 0,
        round: 1,
        postTitle: post.title,
        postAuthor: post.author,
        postUpvotes: post.upvotes,
        correctSub: randomSub,
        options: generateOptions(randomSub, pool),
        selectedAnswer: '',
        isCorrect: null,
        timeLeft: mode === 'timed' ? 60 : 0,
        timerActive: mode === 'timed',
      });
    };

    // Start daily challenge
    const startDaily = async (difficulty: string) => {
      if (game.dailyPlayed) {
        context.ui.showToast('You already played today! Come back tomorrow.');
        return;
      }

      const pool = getSubredditPool(difficulty);
      const seed = getDailySeed();
      const rng = seededRandom(seed);
      
      // Pick subreddit deterministically for today
      const subIndex = Math.floor(rng() * pool.length);
      const randomSub = pool[subIndex];
      
      const post = await fetchPost(randomSub);
      if (!post) {
        context.ui.showToast('Error loading, try again!');
        return;
      }

      updateGame({
        screen: 'playing',
        mode: 'daily',
        difficulty,
        score: 0,
        streak: 0,
        bestStreak: 0,
        round: 1,
        postTitle: post.title,
        postAuthor: post.author,
        postUpvotes: post.upvotes,
        correctSub: randomSub,
        options: generateOptions(randomSub, pool),
        selectedAnswer: '',
        isCorrect: null,
        timeLeft: 0,
        timerActive: false,
      });
    };

    // Handle answer
    const handleAnswer = async (answer: string) => {
      if (game.selectedAnswer) return;

      const correct = answer === game.correctSub;
      const basePoints = game.difficulty === 'easy' ? 5 : game.difficulty === 'hard' ? 15 : 10;
      const streakBonus = game.streak * 3;
      const points = correct ? basePoints + streakBonus : 0;
      const newScore = game.score + points;
      const newStreak = correct ? game.streak + 1 : 0;
      const newBestStreak = Math.max(game.bestStreak, newStreak);

      updateGame({
        selectedAnswer: answer,
        isCorrect: correct,
        score: newScore,
        streak: newStreak,
        bestStreak: newBestStreak,
        screen: 'result',
        timerActive: game.mode === 'timed', // Keep timer running in Speed Run!
      });
    };

    // Next round or game over
    const handleNextRound = async () => {
      const isDaily = game.mode === 'daily';
      const isLastRound = game.round >= game.maxRounds;

      if (isDaily && isLastRound) {
        // Save daily score
        const userId = context.userId ?? 'anonymous';
        const today = getTodayString();
        
        if (game.score > game.dailyHighScore) {
          await context.redis.set(`guessr:daily:${userId}`, game.score.toString());
          await context.redis.zAdd(`guessr:lb:daily:${today}`, { member: username, score: game.score });
        }
        await context.redis.set(`guessr:dailydate:${userId}`, today);
        
        updateGame({ 
          screen: 'gameOver', 
          dailyHighScore: Math.max(game.dailyHighScore, game.score),
          dailyPlayed: true,
        });
        return;
      }

      // Load next round
      const pool = getSubredditPool(game.difficulty);
      const randomSub = pool[Math.floor(Math.random() * pool.length)];
      
      const post = await fetchPost(randomSub);
      if (!post) {
        context.ui.showToast('Error loading, try again!');
        return;
      }

      updateGame({
        screen: 'playing',
        round: game.round + 1,
        postTitle: post.title,
        postAuthor: post.author,
        postUpvotes: post.upvotes,
        correctSub: randomSub,
        options: generateOptions(randomSub, pool),
        selectedAnswer: '',
        isCorrect: null,
        timerActive: game.mode === 'timed',
      });
    };

    // End endless/timed game
    const handleEndGame = async () => {
      const userId = context.userId ?? 'anonymous';
      const key = game.mode === 'timed' ? 'timed' : 'endless';
      const highScore = game.mode === 'timed' ? game.timedHighScore : game.endlessHighScore;
      
      if (game.score > highScore) {
        await context.redis.set(`guessr:${key}:${userId}`, game.score.toString());
        await context.redis.zAdd(`guessr:lb:${key}`, { member: username, score: game.score });
      }
      
      const updates: Partial<typeof game> = { screen: 'gameOver', timerActive: false };
      if (game.mode === 'timed') {
        updates.timedHighScore = Math.max(game.timedHighScore, game.score);
      } else {
        updates.endlessHighScore = Math.max(game.endlessHighScore, game.score);
      }
      updateGame(updates);
    };

    // Timer for Speed Run mode
    const timer = useInterval(async () => {
      if (game.mode === 'timed' && (game.screen === 'playing' || game.screen === 'result') && game.timeLeft > 0) {
        const newTime = game.timeLeft - 1;
        if (newTime <= 0) {
          // Time's up! End the game
          timer.stop();
          const userId = context.userId ?? 'anonymous';
          if (game.score > game.timedHighScore) {
            await context.redis.set(`guessr:timed:${userId}`, game.score.toString());
            await context.redis.zAdd('guessr:lb:timed', { member: username, score: game.score });
          }
          updateGame({ 
            screen: 'gameOver', 
            timeLeft: 0, 
            timerActive: false,
            timedHighScore: Math.max(game.timedHighScore, game.score),
          });
        } else {
          updateGame({ timeLeft: newTime });
        }
      }
    }, 1000);

    // Start/stop timer based on game state
    if (game.mode === 'timed' && (game.screen === 'playing' || game.screen === 'result') && game.timerActive && game.timeLeft > 0) {
      timer.start();
    } else {
      timer.stop();
    }

    // Leaderboard
    const [leaderboard, setLeaderboard] = useState<Array<{member: string; score: number}>>([]);
    const [lbMode, setLbMode] = useState('daily');
    
    const showLeaderboard = async (mode: string) => {
      const key = mode === 'daily' ? `guessr:lb:daily:${getTodayString()}` : `guessr:lb:${mode}`;
      const data = await context.redis.zRange(key, 0, 9, { by: 'rank', reverse: true });
      setLeaderboard(data);
      setLbMode(mode);
      updateGame({ screen: 'leaderboard' });
    };

    // ============ SCREENS ============

    // MENU
    if (game.screen === 'menu') {
      return (
        <blocks height="tall">
          <vstack grow backgroundColor="neutral-background" alignment="center" padding="small" gap="small">
            <text size="xlarge" weight="bold" color="#FF4500">🎯 SubredditGuessr</text>
            
            {/* Daily Challenge */}
            <vstack backgroundColor="#FF450015" cornerRadius="medium" padding="small" gap="small" width="100%">
              <hstack alignment="center middle">
                <text size="medium" weight="bold">📅 Daily Challenge</text>
                {game.dailyPlayed && <text size="small" color="green"> ✓</text>}
              </hstack>
              <hstack gap="small">
                <button size="small" appearance={game.dailyPlayed ? "bordered" : "primary"} onPress={() => startDaily('easy')} disabled={game.dailyPlayed}>Easy</button>
                <button size="small" appearance={game.dailyPlayed ? "bordered" : "primary"} onPress={() => startDaily('medium')} disabled={game.dailyPlayed}>Medium</button>
                <button size="small" appearance={game.dailyPlayed ? "bordered" : "primary"} onPress={() => startDaily('hard')} disabled={game.dailyPlayed}>Hard</button>
              </hstack>
            </vstack>

            {/* Endless Mode */}
            <vstack backgroundColor="neutral-background-weak" cornerRadius="medium" padding="small" gap="small" width="100%">
              <text size="medium" weight="bold">♾️ Endless Mode</text>
              <hstack gap="small">
                <button size="small" appearance="secondary" onPress={() => startGame('endless', 'easy')}>Easy</button>
                <button size="small" appearance="secondary" onPress={() => startGame('endless', 'medium')}>Medium</button>
                <button size="small" appearance="secondary" onPress={() => startGame('endless', 'hard')}>Hard</button>
              </hstack>
            </vstack>

            {/* Timed Mode */}
            <vstack backgroundColor="neutral-background-weak" cornerRadius="medium" padding="small" gap="small" width="100%">
              <text size="medium" weight="bold">⏱️ Speed Run</text>
              <hstack gap="small">
                <button size="small" appearance="secondary" onPress={() => startGame('timed', 'easy')}>Easy</button>
                <button size="small" appearance="secondary" onPress={() => startGame('timed', 'medium')}>Medium</button>
                <button size="small" appearance="secondary" onPress={() => startGame('timed', 'hard')}>Hard</button>
              </hstack>
            </vstack>

            {/* High Scores */}
            <hstack gap="large" alignment="center">
              <vstack alignment="center">
                <text size="xsmall" color="neutral-content-weak">Daily</text>
                <text size="medium" weight="bold">{game.dailyHighScore}</text>
              </vstack>
              <vstack alignment="center">
                <text size="xsmall" color="neutral-content-weak">Endless</text>
                <text size="medium" weight="bold">{game.endlessHighScore}</text>
              </vstack>
              <vstack alignment="center">
                <text size="xsmall" color="neutral-content-weak">Speed</text>
                <text size="medium" weight="bold">{game.timedHighScore}</text>
              </vstack>
            </hstack>

            <button appearance="bordered" size="small" onPress={() => showLeaderboard('daily')}>
              📊 Leaderboards
            </button>
          </vstack>
        </blocks>
      );
    }

    // PLAYING
    if (game.screen === 'playing') {
      const diffLabel = game.difficulty === 'easy' ? '🟢 Easy' : game.difficulty === 'hard' ? '🔴 Hard' : '🟡 Medium';
      const modeLabel = game.mode === 'daily' ? '📅 Daily' : game.mode === 'timed' ? `⏱️ ${game.timeLeft}s` : '♾️ Endless';

      return (
        <blocks height="tall">
          <vstack grow backgroundColor="neutral-background" padding="small" gap="small">
            {/* Header */}
            <hstack alignment="center" backgroundColor="neutral-background-weak" cornerRadius="small" padding="small">
              <vstack alignment="center">
                <text size="xsmall" color="neutral-content-weak">Score</text>
                <text size="large" weight="bold">{game.score}</text>
              </vstack>
              <spacer grow />
              {game.mode === 'timed' ? (
                <vstack alignment="center">
                  <text size="xsmall" color="neutral-content-weak">⏱️ Time</text>
                  <text size="large" weight="bold" color={game.timeLeft <= 10 ? '#FF0000' : '#FF4500'}>{game.timeLeft}s</text>
                </vstack>
              ) : (
                <vstack alignment="center">
                  <text size="xsmall" color="neutral-content-weak">🔥 Streak</text>
                  <text size="large" weight="bold" color="#FF4500">{game.streak}</text>
                </vstack>
              )}
              <spacer grow />
              <vstack alignment="center">
                <text size="xsmall" color="neutral-content-weak">{game.mode === 'daily' ? 'Round' : '#'}</text>
                <text size="large" weight="bold">{game.mode === 'daily' ? `${game.round}/10` : game.round}</text>
              </vstack>
            </hstack>

            <hstack alignment="center" gap="medium">
              <text size="xsmall" color="neutral-content-weak">{modeLabel}</text>
              <text size="xsmall" color="neutral-content-weak">{diffLabel}</text>
            </hstack>

            {/* Post Card */}
            <vstack backgroundColor="neutral-background-weak" cornerRadius="medium" padding="medium" gap="small">
              <text size="small" color="neutral-content-weak">📝 Post Title:</text>
              <text size="medium" weight="bold" wrap>
                {game.postTitle.length > 120 ? game.postTitle.substring(0, 120) + '...' : game.postTitle}
              </text>
              <hstack gap="medium">
                <text size="small" color="neutral-content-weak">👤 u/{game.postAuthor}</text>
                <text size="small" color="neutral-content-weak">⬆️ {game.postUpvotes.toLocaleString()}</text>
              </hstack>
            </vstack>

            <text size="medium" weight="bold" alignment="center">Which subreddit?</text>

            {/* 2x2 Options */}
            <vstack gap="small">
              <hstack gap="small">
                <button appearance="secondary" grow onPress={() => handleAnswer(game.options[0])}>r/{game.options[0]}</button>
                <button appearance="secondary" grow onPress={() => handleAnswer(game.options[1])}>r/{game.options[1]}</button>
              </hstack>
              <hstack gap="small">
                <button appearance="secondary" grow onPress={() => handleAnswer(game.options[2])}>r/{game.options[2]}</button>
                <button appearance="secondary" grow onPress={() => handleAnswer(game.options[3])}>r/{game.options[3]}</button>
              </hstack>
            </vstack>

            {game.mode !== 'daily' && (
              <button appearance="plain" size="small" onPress={handleEndGame}>End Game</button>
            )}
          </vstack>
        </blocks>
      );
    }

    // RESULT
    if (game.screen === 'result') {
      const isDaily = game.mode === 'daily';
      const isTimed = game.mode === 'timed';
      const isLastRound = isDaily && game.round >= game.maxRounds;
      const basePoints = game.difficulty === 'easy' ? 5 : game.difficulty === 'hard' ? 15 : 10;
      const earned = game.isCorrect ? basePoints + ((game.streak - 1) * 3) : 0;

      return (
        <blocks height="tall">
          <vstack grow backgroundColor="neutral-background" alignment="center middle" padding="large" gap="medium">
            {/* Show timer for Speed Run */}
            {isTimed && (
              <text size="large" weight="bold" color={game.timeLeft <= 10 ? 'red' : '#FF4500'}>
                ⏱️ {game.timeLeft}s
              </text>
            )}
            
            <text size="xxlarge">{game.isCorrect ? '✅ Correct!' : '❌ Wrong!'}</text>
            
            <text size="medium" color="neutral-content-weak">Answer: r/{game.correctSub}</text>

            {game.isCorrect && (
              <vstack alignment="center" gap="small">
                <text size="large" color="#FF4500">+{earned} points!</text>
                <text size="medium">🔥 Streak: {game.streak}</text>
              </vstack>
            )}

            <vstack alignment="center" backgroundColor="neutral-background-weak" padding="medium" cornerRadius="medium">
              <text size="xlarge" weight="bold">{game.score} pts</text>
              <text size="small" color="neutral-content-weak">
                {isDaily ? `Round ${game.round} of 10` : `${game.round} answered`}
              </text>
            </vstack>

            <spacer size="small" />

            {isDaily ? (
              <button appearance="primary" size="large" onPress={handleNextRound}>
                {isLastRound ? '🏁 See Final Score' : `Next (${game.round + 1}/10) →`}
              </button>
            ) : (
              <hstack gap="medium">
                <button appearance="primary" onPress={handleNextRound}>Next →</button>
                <button appearance="destructive" onPress={handleEndGame}>End</button>
              </hstack>
            )}
          </vstack>
        </blocks>
      );
    }

    // GAME OVER
    if (game.screen === 'gameOver') {
      const modeLabel = game.mode === 'daily' ? 'Daily Challenge' : game.mode === 'timed' ? 'Speed Run' : 'Endless';
      const highScore = game.mode === 'daily' ? game.dailyHighScore : game.mode === 'timed' ? game.timedHighScore : game.endlessHighScore;
      const isNewRecord = game.score >= highScore;

      return (
        <blocks height="tall">
          <vstack grow backgroundColor="neutral-background" alignment="center middle" padding="large" gap="medium">
            <text size="xxlarge" weight="bold">🎮 Game Over!</text>
            
            {isNewRecord && <text size="large" color="#FFD700">🏆 New High Score!</text>}

            <vstack alignment="center" backgroundColor="neutral-background-weak" padding="large" cornerRadius="medium" gap="small">
              <text size="small" color="neutral-content-weak">{modeLabel}</text>
              <text size="xxlarge" weight="bold" color="#FF4500">{game.score}</text>
              <text size="small" color="neutral-content-weak">Best streak: 🔥{game.bestStreak}</text>
            </vstack>

            <vstack alignment="center" gap="small">
              <text size="small" color="neutral-content-weak">High Score: {highScore}</text>
              {game.mode === 'daily' && <text size="small" color="green">✓ Daily complete!</text>}
            </vstack>

            <spacer size="medium" />

            <vstack gap="small" alignment="center">
              {game.mode !== 'daily' && (
                <button appearance="primary" size="large" onPress={() => startGame(game.mode, game.difficulty)}>
                  🔄 Play Again
                </button>
              )}
              <button appearance="secondary" onPress={() => updateGame({ screen: 'menu' })}>
                ← Main Menu
              </button>
            </vstack>
          </vstack>
        </blocks>
      );
    }

    // LEADERBOARD
    if (game.screen === 'leaderboard') {
      return (
        <blocks height="tall">
          <vstack grow backgroundColor="neutral-background" padding="medium" gap="small">
            <text size="xlarge" weight="bold" alignment="center">📊 Leaderboard</text>
            
            <hstack gap="small" alignment="center">
              <button size="small" appearance={lbMode === 'daily' ? 'primary' : 'secondary'} onPress={() => showLeaderboard('daily')}>Daily</button>
              <button size="small" appearance={lbMode === 'endless' ? 'primary' : 'secondary'} onPress={() => showLeaderboard('endless')}>Endless</button>
              <button size="small" appearance={lbMode === 'timed' ? 'primary' : 'secondary'} onPress={() => showLeaderboard('timed')}>Speed</button>
            </hstack>

            <vstack grow backgroundColor="neutral-background-weak" cornerRadius="medium" padding="medium" gap="small">
              {leaderboard.length === 0 ? (
                <text size="medium" alignment="center" color="neutral-content-weak">No scores yet!</text>
              ) : (
                leaderboard.map((entry, idx) => (
                  <hstack key={entry.member} alignment="center middle" padding="small">
                    <text size="large" weight="bold" color={idx === 0 ? '#FFD700' : idx === 1 ? '#C0C0C0' : idx === 2 ? '#CD7F32' : 'neutral-content'}>
                      #{idx + 1}
                    </text>
                    <spacer size="medium" />
                    <text size="medium" grow>u/{entry.member}</text>
                    <text size="medium" weight="bold">{entry.score}</text>
                  </hstack>
                ))
              )}
            </vstack>

            <button appearance="secondary" onPress={() => updateGame({ screen: 'menu' })}>← Back</button>
          </vstack>
        </blocks>
      );
    }

    return (
      <blocks height="tall">
        <vstack grow alignment="center middle">
          <text>Loading...</text>
        </vstack>
      </blocks>
    );
  },
});

Devvit.addMenuItem({
  label: 'Create SubredditGuessr Game',
  location: 'subreddit',
  forUserType: 'moderator',
  onPress: async (_event, context) => {
    const subreddit = await context.reddit.getCurrentSubreddit();
    
    await context.reddit.submitPost({
      title: '🎯 SubredditGuessr - Can you guess the subreddit?',
      subredditName: subreddit.name,
      preview: (
        <vstack alignment="center middle" padding="large" grow>
          <text size="xlarge" weight="bold">🎯 SubredditGuessr</text>
          <text size="medium">Loading game...</text>
        </vstack>
      ),
    });

    context.ui.showToast('SubredditGuessr game post created!');
  },
});

export default Devvit;
