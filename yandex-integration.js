/**
 * Yandex Games SDK integration for T-Rex Runner.
 * Handles SDK initialization, cloud player data, leaderboards, ads, Game Ready, and localization.
 */

'use strict';

var ysdk = null;
var player = null;
var gameStarted = false;
var isPaused = false;
var gameHasFocus = true;
var LEADERBOARD_NAME = 'highestScore';
var gameplayStarted = false;
var isAdShowing = false;
var firstLaunch = true;

var currentLang = 'ru';
var runnerReady = false;
var sdkLanguageReady = false;
var cloudProgressReady = false;
var gameReady = false;
var loadingReadyCalled = false;
var canAcceptGameInput = false;
var wasPlayingBeforeSdkPause = false;
var loadingProgressValue = 0;

var translations = {
    ru: {
        title: 'T-Rex Runner',
        pressSpace: '\u041d\u0410\u0416\u041c\u0418\u0422\u0415 \u041f\u0420\u041e\u0411\u0415\u041b \u0418\u041b\u0418 \u0421\u0422\u0420\u0415\u041b\u041a\u0423 \u0412\u0412\u0415\u0420\u0425 \u0414\u041b\u042f \u0421\u0422\u0410\u0420\u0422\u0410',
        tapToStart: '\u041a\u041e\u0421\u041d\u0418\u0422\u0415\u0421\u042c, \u0427\u0422\u041e\u0411\u042b \u041d\u0410\u0427\u0410\u0422\u042c',
        soundOn: '\u0412\u044b\u043a\u043b\u044e\u0447\u0438\u0442\u044c \u0437\u0432\u0443\u043a',
        soundOff: '\u0412\u043a\u043b\u044e\u0447\u0438\u0442\u044c \u0437\u0432\u0443\u043a'
    },
    en: {
        title: 'T-Rex Runner',
        pressSpace: 'PRESS SPACE OR UP ARROW TO START',
        tapToStart: 'TAP TO START',
        soundOn: 'Mute sound',
        soundOff: 'Unmute sound'
    }
};

var russianFallbackLanguages = {
    ru: true,
    be: true,
    kk: true,
    uk: true,
    uz: true
};

function normalizeLanguage(langCode) {
    var lang = (langCode || '').toString().toLowerCase().split('-')[0];

    if (translations[lang]) {
        return lang;
    }

    return russianFallbackLanguages[lang] ? 'ru' : 'en';
}

function t(key) {
    var lang = translations[currentLang] || translations.ru;
    return lang[key] || translations.en[key] || translations.ru[key] || key;
}

function getCurrentLanguage() {
    return currentLang;
}

function setCurrentLanguage(langCode) {
    currentLang = normalizeLanguage(langCode);
    document.documentElement.lang = currentLang;
    applyTranslations();
    console.log('Game language from SDK:', currentLang);
}

function setLoadingProgress(progress) {
    loadingProgressValue = Math.max(loadingProgressValue,
        Math.max(0, Math.min(100, progress)));

    var progressEl = document.getElementById('loading-progress');

    if (!progressEl) {
        return;
    }

    progressEl.style.width = loadingProgressValue + '%';
}

function initSDK() {
    setLoadingProgress(25);

    if (typeof YaGames === 'undefined') {
        console.warn('Yandex SDK not loaded, running without SDK');
        sdkLanguageReady = true;
        cloudProgressReady = true;
        startGameOnInit();
        tryFinishLoading();
        return;
    }

    YaGames.init().then(function(_ysdk) {
        console.log('Yandex SDK initialized');
        ysdk = _ysdk;
        setLoadingProgress(45);

        detectLanguageFromSDK();

        if (ysdk.on) {
            ysdk.on('game_api_pause', handlePause);
            ysdk.on('game_api_resume', handleResume);
        }

        initPlayer();
        startGameOnInit();
        tryFinishLoading();
    }).catch(function(err) {
        console.error('Yandex SDK initialization error:', err);
        sdkLanguageReady = true;
        cloudProgressReady = true;
        startGameOnInit();
        tryFinishLoading();
    });
}

function handleSDKError() {
    console.warn('Yandex SDK failed to load, running without SDK');
    sdkLanguageReady = true;
    cloudProgressReady = true;
    startGameOnInit();
    tryFinishLoading();
}

function notifyGameReady() {
    runnerReady = true;
    setLoadingProgress(sdkLanguageReady ? 85 : 65);
    tryFinishLoading();
}

function tryFinishLoading() {
    if (!runnerReady || !sdkLanguageReady || !cloudProgressReady || gameReady) {
        return;
    }

    gameReady = true;
    setLoadingProgress(100);
    hideLoadingScreen(function() {
        canAcceptGameInput = true;
        tryCallLoadingReady();
    });
}

function hideLoadingScreen(callback) {
    var loadingScreen = document.getElementById('loading-screen');

    if (!loadingScreen) {
        callback();
        return;
    }

    var done = false;
    var complete = function() {
        if (done) {
            return;
        }

        done = true;
        loadingScreen.classList.add('loading-screen--removed');
        callback();
    };

    loadingScreen.classList.add('loading-screen--hidden');
    loadingScreen.setAttribute('aria-hidden', 'true');
    window.setTimeout(complete, 300);
}

function tryCallLoadingReady() {
    if (loadingReadyCalled) {
        return;
    }

    if (ysdk && ysdk.features && ysdk.features.LoadingAPI) {
        ysdk.features.LoadingAPI.ready();
        loadingReadyCalled = true;
        console.log('LoadingAPI.ready() called');
    }
}

function callGameplayStart() {
    if (ysdk && ysdk.features && ysdk.features.GameplayAPI && !gameplayStarted) {
        ysdk.features.GameplayAPI.start();
        gameplayStarted = true;
        console.log('GameplayAPI.start() called');
    }
}

function callGameplayStop() {
    if (ysdk && ysdk.features && ysdk.features.GameplayAPI && gameplayStarted) {
        ysdk.features.GameplayAPI.stop();
        gameplayStarted = false;
        console.log('GameplayAPI.stop() called');
    }
}

function detectLanguageFromSDK() {
    if (ysdk && ysdk.environment && ysdk.environment.i18n) {
        setCurrentLanguage(ysdk.environment.i18n.lang);
    }

    sdkLanguageReady = true;
    setLoadingProgress(60);
}

function applyTranslations() {
    var desktopMsg = document.querySelector('.desktop-message');
    var mobileMsg = document.querySelector('.mobile-message');

    if (desktopMsg) {
        desktopMsg.textContent = t('pressSpace');
    }

    if (mobileMsg) {
        mobileMsg.textContent = t('tapToStart');
    }

    document.title = t('title');

    var soundToggle = document.getElementById('sound-toggle');
    if (soundToggle) {
        updateSoundToggleLabel(soundToggle);
    }
}

function updateSoundToggleLabel(soundToggle) {
    if (!soundToggle) {
        return;
    }

    var muted = soundToggle.classList.contains('muted');
    soundToggle.setAttribute('aria-label', muted ? t('soundOff') : t('soundOn'));
}

function initPlayer() {
    if (!ysdk) {
        cloudProgressReady = true;
        tryFinishLoading();
        return;
    }

    ysdk.getPlayer().then(function(_player) {
        player = _player;
        console.log('Player initialized');
        return loadHighScore();
    }).catch(function(err) {
        console.warn('Player initialization error:', err);
    }).then(function() {
        cloudProgressReady = true;
        setLoadingProgress(75);
        tryFinishLoading();
    });
}

function normalizeScore(score) {
    var value = Number(score);
    if (!isFinite(value) || value < 0) {
        return 0;
    }

    return Math.floor(value);
}

function applyHighScore(score) {
    var normalizedScore = normalizeScore(score);

    if (!normalizedScore) {
        return;
    }

    if (window.Runner && Runner.instance_ && typeof Runner.instance_.highestScore !== 'undefined') {
        Runner.instance_.highestScore = Math.max(Runner.instance_.highestScore || 0, normalizedScore);

        if (Runner.instance_.distanceMeter) {
            Runner.instance_.distanceMeter.setHighScore(Runner.instance_.highestScore);
        }
    }
}

function loadHighScore() {
    if (!player) {
        return Promise.resolve(0);
    }

    return player.getData(['highestScore']).then(function(data) {
        var cloudScore = data && data.highestScore !== undefined ?
            normalizeScore(data.highestScore) : 0;

        applyHighScore(cloudScore);
        console.log('Loaded cloud high score:', cloudScore);
        return cloudScore;
    }).catch(function(err) {
        console.warn('Error loading cloud high score:', err);
        return 0;
    });
}

function syncHighScoreToPlayer(score) {
    if (!player) {
        console.log('Cannot save cloud high score: player not initialized');
        return;
    }

    var normalizedScore = normalizeScore(score);
    player.setData({ highestScore: normalizedScore }, true).then(function() {
        console.log('High score saved to cloud player data:', normalizedScore);
    }).catch(function(err) {
        console.warn('Error saving high score to cloud player data:', err);
    });
}

function saveHighScore(score) {
    var normalizedScore = normalizeScore(score);
    applyHighScore(normalizedScore);
    syncHighScoreToPlayer(normalizedScore);
    saveToLeaderboard(normalizedScore);
}

function saveToLeaderboard(score) {
    if (!ysdk || !player) {
        console.log('Cannot save to leaderboard: SDK or player not initialized');
        return;
    }

    if (!player.isAuthorized || !player.isAuthorized()) {
        console.log('Player not authorized, skipping leaderboard save');
        return;
    }

    ysdk.isAvailableMethod('leaderboards.setScore').then(function(isAvailable) {
        if (!isAvailable) {
            console.log('Leaderboard method not available');
            return;
        }

        ysdk.leaderboards.setScore(LEADERBOARD_NAME, normalizeScore(score)).then(function() {
            console.log('Score saved to leaderboard:', score);
        }).catch(function(err) {
            console.warn('Error saving to leaderboard:', err);
        });
    }).catch(function(err) {
        console.warn('Error checking leaderboard availability:', err);
    });
}

function showFullscreenAd(callback) {
    if (!ysdk || !ysdk.adv || !ysdk.adv.showFullscreenAdv) {
        console.log('SDK ad API not initialized, skipping ad');
        if (callback) {
            callback();
        }
        return;
    }

    isAdShowing = true;
    callGameplayStop();
    pauseGame();
    console.log('Showing fullscreen ad...');

    ysdk.adv.showFullscreenAdv({
        callbacks: {
            onOpen: function() {
                console.log('Ad opened');
                isAdShowing = true;
            },
            onClose: function(wasShown) {
                console.log('Ad closed, was shown:', wasShown);
                isAdShowing = false;
                if (callback) {
                    callback();
                } else {
                    resumeGame();
                    callGameplayStart();
                }
            },
            onError: function(error) {
                console.error('Ad error:', error);
                isAdShowing = false;
                if (callback) {
                    callback();
                } else {
                    resumeGame();
                    callGameplayStart();
                }
            }
        }
    });
}

function handlePause() {
    console.log('GAME PAUSED (game_api_pause)');
    isPaused = true;
    gameHasFocus = false;
    wasPlayingBeforeSdkPause = !!(Runner.instance_ &&
        Runner.instance_.playing && !Runner.instance_.crashed);

    callGameplayStop();

    if (wasPlayingBeforeSdkPause && Runner.instance_) {
        Runner.instance_.stop();

        if (Runner.instance_.audioContext) {
            Runner.instance_.audioContext.suspend().catch(function(err) {
                console.warn('Error suspending audio:', err);
            });
        }
    }
}

function handleResume() {
    console.log('GAME RESUMED (game_api_resume)');
    isPaused = false;
    gameHasFocus = true;

    if (wasPlayingBeforeSdkPause && Runner.instance_ && !Runner.instance_.crashed) {
        if (Runner.instance_.audioContext) {
            Runner.instance_.audioContext.resume().catch(function(err) {
                console.warn('Error resuming audio:', err);
            });
        }

        Runner.instance_.tRex.reset();
        Runner.instance_.play();
        callGameplayStart();
    }

    wasPlayingBeforeSdkPause = false;
}

function pauseGame() {
    if (Runner.instance_ && Runner.instance_.isRunning && Runner.instance_.isRunning()) {
        Runner.instance_.stop();

        if (Runner.instance_.audioContext) {
            Runner.instance_.audioContext.suspend().catch(function(err) {
                console.warn('Error suspending audio in pauseGame:', err);
            });
        }
    }
}

function resumeGame() {
    if (Runner.instance_ && Runner.instance_.activated && !Runner.instance_.crashed) {
        if (Runner.instance_.audioContext) {
            Runner.instance_.audioContext.resume().catch(function(err) {
                console.warn('Error resuming audio in resumeGame:', err);
            });
        }

        Runner.instance_.tRex.reset();
        Runner.instance_.play();
    }
}

function startGameOnInit() {
    if (!gameStarted) {
        gameStarted = true;
        console.log('Game ready to start');
    }
}

function getHighScore() {
    if (!player) {
        return Promise.resolve(0);
    }

    return player.getData(['highestScore']).then(function(data) {
        return data && data.highestScore ? normalizeScore(data.highestScore) : 0;
    }).catch(function() {
        return 0;
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
        setLoadingProgress(10);
    });
} else {
    setLoadingProgress(10);
}
