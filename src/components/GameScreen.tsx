import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from 'react';
import { POKEMON_NAMES, getPokemonName } from '../data';
import { contextNeighborIds, formatDexId } from '../lib/display';
import { evaluateAnswer } from '../lib/matching';
import {
  buildSequentialIds,
  directionForMode,
  sessionPool,
  sessionScopeLabel,
  weakPool,
  type SessionConfig,
} from '../lib/session';
import { chooseNext } from '../lib/srs';
import { computeStats } from '../lib/stats';
import { createAttempt, recordAttempt } from '../lib/storage';
import {
  reactionOfFirstInput,
  shouldCaptureReaction,
  writingLimitMs,
  writingOfSubmit,
} from '../lib/timing';
import type { AppState, DeviceType, MatchResult } from '../types';
import DualTimer from './DualTimer';
import FeedbackCard from './FeedbackCard';
import GameSummary from './GameSummary';
import QuestionCard from './QuestionCard';
import SessionHud from './SessionHud';
import {
  EMPTY_TIMING,
  type FeedbackState,
  type SequentialSeriesState,
  type SessionTotals,
  type TimingSnapshot,
  type TrainingQuestion,
} from './gameTypes';
import { useSpriteMap } from './useSpriteMap';

const WRONG_MATCH: MatchResult = {
  outcome: 'wrong',
  delta: null,
  matchedId: null,
  typoDistance: null,
};

const EMPTY_SESSION: SessionTotals = {
  attempts: 0,
  correct: 0,
  reactionTotalMs: 0,
  reactionCount: 0,
};

export interface GameScreenProps {
  state: AppState;
  onStateChange: Dispatch<SetStateAction<AppState>>;
  device: DeviceType;
  config: SessionConfig;
  onExit: () => void;
  onShowStats?: () => void;
  /** Ends the session immediately, e.g. from the HUD "Terminar" button. */
  onEndSession?: () => void;
  /** Marks the session as finished without leaving the summary. */
  onSessionFinished?: () => void;
}

export default function GameScreen({
  state,
  onStateChange,
  device,
  config,
  onExit,
  onShowStats,
  onEndSession,
  onSessionFinished,
}: GameScreenProps) {
  const sessionPoolIds = useMemo(() => sessionPool(config), [config]);
  const weakPoints = useMemo(
    () => weakPool(sessionPoolIds, state.progress),
    [sessionPoolIds, state.progress],
  );
  const hasSessionProgress = Object.keys(state.progress).length > 0;
  const weakFallback =
    config.mode === 'weak' && !hasSessionProgress;
  const pool =
    config.mode === 'weak' && !weakFallback ? weakPoints : sessionPoolIds;

  const summaryStats = useMemo(
    () => computeStats(state.progress, sessionPoolIds.map((pokemon) => pokemon.id)),
    [sessionPoolIds, state.progress],
  );

  const poolGenerations = useMemo(
    () => [...new Set(pool.map((pokemon) => pokemon.generation))],
    [pool],
  );
  const { sprites, resolved, failed, requestGenerations } =
    useSpriteMap(poolGenerations);

  const [question, setQuestion] = useState<TrainingQuestion | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [input, setInput] = useState('');
  const [finished, setFinished] = useState(false);
  const [session, setSession] = useState<SessionTotals>(EMPTY_SESSION);
  const [timing, setTiming] = useState<TimingSnapshot>(EMPTY_TIMING);

  const bootedRef = useRef(false);
  const tokenRef = useRef(0);
  const lastIdRef = useRef<number | undefined>(undefined);
  const seriesRef = useRef<SequentialSeriesState | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const questionStartRef = useRef<number | null>(null);
  const reactionEndRef = useRef<number | null>(null);
  const writingStartRef = useRef<number | null>(null);
  const startedTokenRef = useRef<number | null>(null);
  const finishedNotifiedRef = useRef(false);

  const createQuestion = useCallback((): TrainingQuestion | null => {
    if (pool.length === 0) return null;

    const token = tokenRef.current + 1;
    tokenRef.current = token;

    if (config.mode === 'sequential') {
      let series = seriesRef.current;
      if (series === null || series.index >= series.ids.length) {
        const ids = buildSequentialIds(pool, state.settings.sequentialLength);
        if (ids.length === 0) return null;
        series = { ids, index: 0 };
        seriesRef.current = series;
      }

      const targetId = series.ids[series.index];
      const target = getPokemonName(targetId);
      if (!target) return null;

      const seriesSnapshot: SequentialSeriesState = {
        ids: series.ids,
        index: series.index,
      };
      series.index += 1;

      return {
        token,
        target,
        direction: directionForMode('sequential'),
        series: seriesSnapshot,
      };
    }

    const weights: Record<number, number> = {};
    for (const pokemon of pool) {
      weights[pokemon.id] = state.progress[pokemon.id]?.weight ?? 1;
    }

    const target = chooseNext(pool, weights, lastIdRef.current);
    if (!target) return null;
    lastIdRef.current = target.id;

    return {
      token,
      target,
      direction: directionForMode(config.mode),
    };
  }, [config.mode, pool, state.progress, state.settings.sequentialLength]);

  useEffect(() => {
    if (bootedRef.current || finished) return;
    if (pool.length === 0) return;

    bootedRef.current = true;
    const next = createQuestion();
    if (next) {
      setQuestion(next);
    } else {
      setFinished(true);
    }
  }, [createQuestion, finished, pool.length]);

  const waitingForSprite =
    question !== null &&
    config.spriteVisibility !== 'feedback' &&
    !resolved.has(question.target.generation) &&
    !failed.has(question.target.generation);

  useLayoutEffect(() => {
    if (!question) {
      startedTokenRef.current = null;
      questionStartRef.current = null;
      reactionEndRef.current = null;
      writingStartRef.current = null;
      setTiming(EMPTY_TIMING);
      return;
    }

    if (feedback) return;

    if (waitingForSprite) {
      startedTokenRef.current = null;
      questionStartRef.current = null;
      reactionEndRef.current = null;
      writingStartRef.current = null;
      setTiming(EMPTY_TIMING);
      return;
    }

    if (startedTokenRef.current === question.token) return;

    const now = performance.now();
    startedTokenRef.current = question.token;
    questionStartRef.current = now;
    reactionEndRef.current = null;
    writingStartRef.current = null;
    setTiming({
      questionStartedAt: now,
      reactionEndAt: null,
      writingStartAt: null,
      writingEndAt: null,
    });
  }, [question, feedback, waitingForSprite]);

  useEffect(() => {
    if (!question || feedback || waitingForSprite) return;
    inputRef.current?.focus();
  }, [question?.token, feedback, waitingForSprite]);

  useEffect(() => {
    if (!feedback) return;
    nextButtonRef.current?.focus();
  }, [feedback]);

  useEffect(() => {
    if (!question) return;
    requestGenerations([question.target.generation]);
  }, [question, requestGenerations]);

  useEffect(() => {
    if (!feedback) return;

    const ids = new Set<number>(contextNeighborIds(feedback.target.id));
    if (feedback.attempt.matchedId !== null) {
      ids.add(feedback.attempt.matchedId);
    }

    const generations: number[] = [];
    for (const id of ids) {
      const pokemon = getPokemonName(id);
      if (pokemon) generations.push(pokemon.generation);
    }
    requestGenerations(generations);
  }, [feedback, requestGenerations]);

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const value = event.target.value;
    setInput(value);

    if (!shouldCaptureReaction(value, reactionEndRef.current !== null)) {
      return;
    }

    const startedAt = questionStartRef.current;
    if (startedAt === null) return;

    const now = performance.now();
    reactionEndRef.current = now;
    writingStartRef.current = now;
    setTiming((previous) => ({
      ...previous,
      reactionEndAt: now,
      writingStartAt: now,
    }));
  }

  function finalizeAttempt(
    rawInput: string,
    match: MatchResult,
    skip = false,
  ) {
    if (!question || feedback) return;

    // Close the mobile keyboard as soon as the answer is submitted.
    inputRef.current?.blur();

    const now = performance.now();
    const startedAt = questionStartRef.current;
    const reactionEndAt = reactionEndRef.current ?? now;
    const writingStartAt = writingStartRef.current;
    // A skip is not a real timing sample: store zero so averages are unaffected.
    const reactionMs = skip
      ? 0
      : reactionOfFirstInput(startedAt, reactionEndAt);
    const writingMs = skip ? 0 : writingOfSubmit(writingStartAt, now);
    const writingLength =
      question.direction === 'number-to-name'
        ? question.target.name.length
        : String(question.target.id).length;
    const attemptWritingLimit = writingLimitMs(
      writingLength,
      device,
      state.settings,
      state.calibrations[device],
    );

    const attempt = createAttempt({
      expected: question.target,
      direction: question.direction,
      input: skip ? '' : rawInput,
      match,
      reactionMs,
      writingMs,
      device,
      settings: state.settings,
      calibration: state.calibrations[device],
      timestamp: Date.now(),
    });

    onStateChange((previous) => recordAttempt(previous, attempt));

    reactionEndRef.current = reactionEndAt;
    // A skip has no real timing sample, so the feedback card shows "—". Keep
    // the timer consistent: zero the reaction and omit the writing phase.
    setTiming(
      skip
        ? {
            questionStartedAt: startedAt,
            reactionEndAt: startedAt,
            writingStartAt: null,
            writingEndAt: null,
          }
        : {
            questionStartedAt: startedAt,
            reactionEndAt,
            writingStartAt,
            writingEndAt: now,
          },
    );
    const countsReaction =
      attempt.input.trim().length > 0 && attempt.reactionMs > 0;
    setSession((previous) => ({
      attempts: previous.attempts + 1,
      correct:
        previous.correct +
        (attempt.outcome === 'correct' ||
        attempt.outcome === 'correct-typo'
          ? 1
          : 0),
      reactionTotalMs:
        previous.reactionTotalMs +
        (countsReaction ? attempt.reactionMs : 0),
      reactionCount: previous.reactionCount + (countsReaction ? 1 : 0),
    }));
    setFeedback({
      attempt,
      target: question.target,
      direction: question.direction,
      writingLimitMs: attemptWritingLimit,
      skipped: skip,
    });
    setInput('');
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!question || feedback) return;
    if (input.trim().length === 0) return;

    const match = evaluateAnswer(
      question.direction,
      input,
      question.target,
      POKEMON_NAMES,
    );
    finalizeAttempt(input, match);
  }

  function handleSkip() {
    if (!question || feedback) return;
    finalizeAttempt(input, WRONG_MATCH, true);
  }

  function handleNext() {
    if (!feedback) return;

    const next = createQuestion();
    setFeedback(null);
    setInput('');

    if (!next) {
      setQuestion(null);
      setFinished(true);
      return;
    }

    setQuestion(next);
  }

  const writingLength = question
    ? question.direction === 'number-to-name'
      ? question.target.name.length
      : String(question.target.id).length
    : 0;
  const currentWritingLimit = writingLimitMs(
    writingLength,
    device,
    state.settings,
    state.calibrations[device],
  );

  const questionNumber = feedback
    ? session.attempts
    : session.attempts + 1;
  const stimulusAnnouncement = question
    ? `Nueva pregunta: ${
        question.direction === 'number-to-name'
          ? formatDexId(question.target.id)
          : question.target.name
      }`
    : '';
  const isEmpty =
    !finished && question === null && feedback === null && pool.length === 0;
  const sessionOver = finished || isEmpty;

  useEffect(() => {
    if (!sessionOver || finishedNotifiedRef.current) return;
    finishedNotifiedRef.current = true;
    onSessionFinished?.();
  }, [onSessionFinished, sessionOver]);

  if (sessionOver) {
    return (
      <div className="screen game-screen game-screen--summary">
        <GameSummary
          variant={finished && session.attempts > 0 ? 'finished' : 'empty'}
          session={session}
          scopeLabel={sessionScopeLabel(config.generations)}
          poolSize={summaryStats.poolSize}
          masteredPercent={summaryStats.masteredPercent}
          onExit={onExit}
          onShowStats={onShowStats}
        />
      </div>
    );
  }

  return (
    <section
      className={`screen game-screen${
        feedback ? ' game-screen--feedback' : ' game-screen--question'
      }`}
      aria-labelledby="game-title"
    >
      <div className="visually-hidden" aria-live="polite" aria-atomic="true">
        {stimulusAnnouncement}
      </div>

      <SessionHud
        mode={config.mode}
        generations={config.generations}
        questionNumber={questionNumber}
        session={session}
        series={question?.series}
        onExit={onEndSession ?? onExit}
      />

      {weakFallback && (
        <p className="weak-fallback-note" role="status">
          Aún no hay puntos débiles en esta sesión; se entrena toda la
          selección.
        </p>
      )}

      {question && !waitingForSprite && (
        <DualTimer
          timing={timing}
          reactionThresholdMs={state.settings.reactionThresholdMs}
          writingLimitMs={feedback?.writingLimitMs ?? currentWritingLimit}
          frozen={feedback !== null}
        />
      )}

      {!question ? (
        <div className="game-loading panel" role="status">
          Preparando la sesión…
        </div>
      ) : waitingForSprite ? (
        <div className="game-loading panel" role="status">
          Cargando sprites…
        </div>
      ) : feedback ? (
        <FeedbackCard
          feedback={feedback}
          sprites={sprites}
          nextButtonRef={nextButtonRef}
          onNext={handleNext}
          onFinish={onEndSession ?? onExit}
        />
      ) : (
        <QuestionCard
          question={question}
          input={input}
          inputRef={inputRef}
          sprite={sprites.get(question.target.id)}
          spriteVisibility={config.spriteVisibility}
          onInputChange={handleInputChange}
          onSubmit={handleSubmit}
          onSkip={handleSkip}
          onEscape={handleSkip}
          onFinish={onEndSession ?? onExit}
        />
      )}
    </section>
  );
}
