import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, GRADIENTS } from '../theme/tokens';

export interface RoomGamesState {
  quiz: {
    active: boolean;
    question: {
      id: string;
      question: string;
      options: string[];
      answerIndex: number;
    } | null;
    answeredCount: number;
    scores: Record<string, number>;
  };
  ttt: {
    active: boolean;
    board: (string | null)[];
    playerX: { id: string; name: string } | null;
    playerO: { id: string; name: string } | null;
    turn: 'X' | 'O';
    winner: string | null;
  };
  word: {
    active: boolean;
    emojis?: string;
    hint?: string;
    length?: number;
    winnerName?: string | null;
    revealedWord?: string | null;
  };
}

interface MiniGamesDrawerProps {
  visible: boolean;
  onClose: () => void;
  games: RoomGamesState | null;
  currentUserId: string;
  onSendWs: (msg: Record<string, unknown>) => void;
  onOpenCheckin: () => void;
}

type GameTab = 'quiz' | 'ttt' | 'word' | 'checkin';

/**
 * Bottom overlay drawer over the live chatroom (matching Screenshot 4's overlay layout),
 * strictly containing safe, non-gambling social mini-games only.
 */
export function MiniGamesDrawer({
  visible,
  onClose,
  games,
  currentUserId,
  onSendWs,
  onOpenCheckin,
}: MiniGamesDrawerProps) {
  const [tab, setTab] = useState<GameTab>('quiz');
  const [wordGuessInput, setWordGuessInput] = useState('');

  const quiz = games?.quiz;
  const ttt = games?.ttt;
  const word = games?.word;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={styles.topDismiss} activeOpacity={1} onPress={onClose} />
        <LinearGradient colors={['#0a6882', '#063d52', '#042736']} style={styles.drawer}>
          {/* Header row matching Screenshot 4 */}
          <View style={styles.header}>
            <TouchableOpacity onPress={onClose} style={styles.backPill}>
              <Text style={styles.backArrow}>‹ Back</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>🎮 Social Party Games</Text>
            <View style={styles.safeTag}>
              <Text style={styles.safeTagText}>Safe • Free</Text>
            </View>
          </View>

          {/* Game switcher pills */}
          <View style={styles.tabStrip}>
            {[
              { id: 'quiz', label: '🧠 Live Quiz' },
              { id: 'ttt', label: '⭕ Tic-Tac-Toe' },
              { id: 'word', label: '🔤 Word Puzzle' },
              { id: 'checkin', label: '🎁 Check-in' },
            ].map((item) => (
              <TouchableOpacity
                key={item.id}
                onPress={() => {
                  if (item.id === 'checkin') {
                    onClose();
                    onOpenCheckin();
                    return;
                  }
                  setTab(item.id as GameTab);
                }}
                style={[styles.tabPill, tab === item.id && styles.tabPillActive]}
              >
                <Text style={[styles.tabText, tab === item.id && styles.tabTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 20 }}>
            {tab === 'quiz' ? (
              <View style={styles.panel}>
                <View style={styles.panelTop}>
                  <Text style={styles.panelTitle}>Live Room Trivia</Text>
                  <TouchableOpacity
                    onPress={() => onSendWs({ type: 'quiz_start' })}
                    style={styles.actionBtn}
                  >
                    <Text style={styles.actionBtnText}>
                      {quiz?.active ? 'Next Question' : 'Start Quiz'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {quiz?.active && quiz.question ? (
                  <View>
                    <Text style={styles.questionText}>{quiz.question.question}</Text>
                    {quiz.question.options.map((opt, idx) => (
                      <TouchableOpacity
                        key={idx}
                        onPress={() => onSendWs({ type: 'quiz_answer', optionIndex: idx })}
                        style={styles.optionBtn}
                      >
                        <Text style={styles.optionText}>
                          {String.fromCharCode(65 + idx)}. {opt}
                        </Text>
                      </TouchableOpacity>
                    ))}
                    <Text style={styles.metaLine}>
                      Answered in room: {quiz.answeredCount} • +10 XP for correct answer
                    </Text>
                    {Object.keys(quiz.scores || {}).length > 0 ? (
                      <View style={styles.scoreCard}>
                        <Text style={styles.scoreHeader}>Room Leaderboard:</Text>
                        {Object.entries(quiz.scores).map(([name, pts]) => (
                          <Text key={name} style={styles.scoreRow}>
                            🏆 {name}: {pts} pts
                          </Text>
                        ))}
                      </View>
                    ) : null}
                  </View>
                ) : (
                  <Text style={styles.emptyHint}>
                    Tap “Start Quiz” to launch a live trivia question for everyone in the chatroom!
                  </Text>
                )}
              </View>
            ) : null}

            {tab === 'ttt' ? (
              <View style={styles.panel}>
                <View style={styles.panelTop}>
                  <Text style={styles.panelTitle}>1v1 Tic-Tac-Toe</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {ttt?.active && !ttt.playerO && ttt.playerX?.id !== currentUserId ? (
                      <TouchableOpacity
                        onPress={() => onSendWs({ type: 'ttt_join' })}
                        style={styles.actionBtn}
                      >
                        <Text style={styles.actionBtnText}>Join as O</Text>
                      </TouchableOpacity>
                    ) : null}
                    <TouchableOpacity
                      onPress={() => onSendWs({ type: 'ttt_start' })}
                      style={styles.actionBtn}
                    >
                      <Text style={styles.actionBtnText}>New Match</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {ttt?.active ? (
                  <View style={{ alignItems: 'center' }}>
                    <Text style={styles.metaLine}>
                      X: {ttt.playerX?.name || '—'}  vs  O: {ttt.playerO?.name || 'Waiting...'}
                    </Text>
                    <Text style={styles.turnBanner}>
                      {ttt.winner
                        ? ttt.winner === 'DRAW'
                          ? 'Match Draw!'
                          : `Winner: ${ttt.winner === 'X' ? ttt.playerX?.name : ttt.playerO?.name} (${ttt.winner})`
                        : `Turn: ${ttt.turn}`}
                    </Text>
                    <View style={styles.board}>
                      {ttt.board.map((cell, idx) => (
                        <TouchableOpacity
                          key={idx}
                          onPress={() => onSendWs({ type: 'ttt_move', cellIndex: idx })}
                          style={styles.cell}
                        >
                          <Text
                            style={[
                              styles.cellText,
                              cell === 'X' ? { color: COLORS.goldPrimary } : { color: '#7ef5b1' },
                            ]}
                          >
                            {cell || ''}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                ) : (
                  <Text style={styles.emptyHint}>
                    Tap “New Match” to start a 1v1 board match in this room. Another member can tap “Join as O”.
                  </Text>
                )}
              </View>
            ) : null}

            {tab === 'word' ? (
              <View style={styles.panel}>
                <View style={styles.panelTop}>
                  <Text style={styles.panelTitle}>Emoji Word Guess</Text>
                  <TouchableOpacity
                    onPress={() => onSendWs({ type: 'word_start' })}
                    style={styles.actionBtn}
                  >
                    <Text style={styles.actionBtnText}>
                      {word?.active ? 'Next Puzzle' : 'Start Puzzle'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {word?.active ? (
                  <View>
                    <Text style={styles.emojiClue}>{word.emojis}</Text>
                    <Text style={styles.metaLine}>
                      Hint: {word.hint} ({word.length} letters)
                    </Text>
                    {word.winnerName ? (
                      <Text style={styles.winnerText}>
                        🎉 {word.winnerName} solved it! Word: {word.revealedWord}
                      </Text>
                    ) : (
                      <View style={styles.guessRow}>
                        <TextInput
                          value={wordGuessInput}
                          onChangeText={setWordGuessInput}
                          placeholder="Type your guess..."
                          placeholderTextColor="#9ac7d6"
                          autoCapitalize="characters"
                          style={styles.guessInput}
                        />
                        <TouchableOpacity
                          onPress={() => {
                            if (!wordGuessInput.trim()) return;
                            onSendWs({ type: 'word_guess', guess: wordGuessInput.trim() });
                            setWordGuessInput('');
                          }}
                        >
                          <LinearGradient colors={GRADIENTS.goldCard} style={styles.guessBtn}>
                            <Text style={styles.guessBtnText}>Guess</Text>
                          </LinearGradient>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                ) : (
                  <Text style={styles.emptyHint}>
                    Tap “Start Puzzle” to challenge the room with an emoji word clue!
                  </Text>
                )}
              </View>
            ) : null}
          </ScrollView>
        </LinearGradient>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  topDismiss: {
    flex: 1,
  },
  drawer: {
    height: '68%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 2,
    borderColor: COLORS.goldPrimary,
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  backPill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  backArrow: { color: '#fff', fontWeight: '700', fontSize: 13 },
  headerTitle: { color: COLORS.goldLight, fontWeight: '800', fontSize: 16 },
  safeTag: {
    backgroundColor: 'rgba(46,201,107,0.25)',
    borderWidth: 1,
    borderColor: COLORS.emeraldGlow,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  safeTagText: { color: '#b4ffd0', fontSize: 11, fontWeight: '700' },
  tabStrip: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
    flexWrap: 'wrap',
  },
  tabPill: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 16,
  },
  tabPillActive: {
    backgroundColor: COLORS.goldPrimary,
  },
  tabText: { color: '#e6f6fc', fontSize: 12, fontWeight: '700' },
  tabTextActive: { color: COLORS.textDark },
  body: { flex: 1 },
  panel: {
    backgroundColor: 'rgba(0,0,0,0.24)',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  panelTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  panelTitle: { color: COLORS.goldLight, fontSize: 15, fontWeight: '800' },
  actionBtn: {
    backgroundColor: COLORS.emeraldBright,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  actionBtnText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  questionText: { color: '#fff', fontSize: 15, fontWeight: '700', marginBottom: 10 },
  optionBtn: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    padding: 11,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(245,194,66,0.3)',
  },
  optionText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  metaLine: { color: '#b5e3f2', fontSize: 12, marginTop: 4, textAlign: 'center' },
  scoreCard: {
    marginTop: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 10,
    padding: 8,
  },
  scoreHeader: { color: COLORS.goldPrimary, fontWeight: '700', fontSize: 12, marginBottom: 4 },
  scoreRow: { color: '#fff', fontSize: 12 },
  emptyHint: { color: '#c4e6f2', fontSize: 13, lineHeight: 19 },
  turnBanner: { color: COLORS.goldLight, fontWeight: '800', fontSize: 14, marginVertical: 8 },
  board: {
    width: 216,
    height: 216,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  cell: {
    width: 68,
    height: 68,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(245,194,66,0.35)',
  },
  cellText: { fontSize: 30, fontWeight: '900' },
  emojiClue: { fontSize: 38, textAlign: 'center', marginVertical: 10 },
  winnerText: {
    color: '#9ef5be',
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 10,
  },
  guessRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  guessInput: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: '#fff',
    fontWeight: '700',
  },
  guessBtn: {
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  guessBtnText: { color: COLORS.textDark, fontWeight: '800' },
});
