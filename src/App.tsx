/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Dice1, Dice2, Dice3, Dice4, Dice5, Dice6, RotateCcw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// --- Constants & Types ---

type PlayerColor = 'red' | 'green' | 'yellow' | 'blue';

interface Piece {
  id: string;
  color: PlayerColor;
  position: number; // -1 means in base, 0-51 is path, 52-57 is home stretch/home
  isHome: boolean;
}

interface GameState {
  pieces: Piece[];
  currentPlayer: PlayerColor;
  diceValue: number | null;
  isWaitingForRoll: boolean;
  isWaitingForMove: boolean;
  status: string;
  winner: PlayerColor | null;
}

const GRID_SIZE = 15;
const TOTAL_CELLS = GRID_SIZE * GRID_SIZE;

// Path definitions for a 15x15 grid
// Each path is 52 steps long + 6 home stretch steps
const RED_START_INDEX = 121; // (8, 1)
const GREEN_START_INDEX = 21;  // (1, 6)
const YELLOW_START_INDEX = 103; // (6, 13)
const BLUE_START_INDEX = 203; // (13, 8)

// Helper to get grid index from (row, col)
const getIdx = (r: number, c: number) => r * GRID_SIZE + c;

// The common path (52 steps)
const COMMON_PATH: number[] = [
  // Bottom-Left to Top-Left vertical stretch
  getIdx(8, 1), getIdx(8, 2), getIdx(8, 3), getIdx(8, 4), getIdx(8, 5),
  getIdx(9, 6), getIdx(10, 6), getIdx(11, 6), getIdx(12, 6), getIdx(13, 6), getIdx(14, 6),
  getIdx(14, 7), getIdx(14, 8),
  getIdx(13, 8), getIdx(12, 8), getIdx(11, 8), getIdx(10, 8), getIdx(9, 8),
  getIdx(8, 9), getIdx(8, 10), getIdx(8, 11), getIdx(8, 12), getIdx(8, 13), getIdx(8, 14),
  getIdx(7, 14), getIdx(6, 14),
  getIdx(6, 13), getIdx(6, 12), getIdx(6, 11), getIdx(6, 10), getIdx(6, 9),
  getIdx(5, 8), getIdx(4, 8), getIdx(3, 8), getIdx(2, 8), getIdx(1, 8), getIdx(0, 8),
  getIdx(0, 7), getIdx(0, 6),
  getIdx(1, 6), getIdx(2, 6), getIdx(3, 6), getIdx(4, 6), getIdx(5, 6),
  getIdx(6, 5), getIdx(6, 4), getIdx(6, 3), getIdx(6, 2), getIdx(6, 1), getIdx(6, 0),
  getIdx(7, 0), getIdx(8, 0)
];

// Re-orient paths for each color
const getPathForColor = (color: PlayerColor): number[] => {
  let startIndex = 0;
  switch (color) {
    case 'red': startIndex = 0; break; // Starts at (8,1)
    case 'green': startIndex = 39; break; // Starts at (1,6)
    case 'yellow': startIndex = 26; break; // Starts at (6,13)
    case 'blue': startIndex = 13; break; // Starts at (13,8)
  }

  const path = [];
  for (let i = 0; i < 51; i++) {
    path.push(COMMON_PATH[(startIndex + i) % 52]);
  }

  // Add home stretch
  const homeStretch = [];
  switch (color) {
    case 'red':
      for (let i = 1; i <= 6; i++) homeStretch.push(getIdx(7, i));
      break;
    case 'green':
      for (let i = 1; i <= 6; i++) homeStretch.push(getIdx(i, 7));
      break;
    case 'yellow':
      for (let i = 13; i >= 8; i--) homeStretch.push(getIdx(7, i));
      break;
    case 'blue':
      for (let i = 13; i >= 8; i--) homeStretch.push(getIdx(i, 7));
      break;
  }
  return [...path, ...homeStretch];
};

const PATHS: Record<PlayerColor, number[]> = {
  red: getPathForColor('red'),
  green: getPathForColor('green'),
  yellow: getPathForColor('yellow'),
  blue: getPathForColor('blue'),
};

// Base positions (for pieces not on path)
const BASE_POSITIONS: Record<PlayerColor, number[]> = {
  red: [getIdx(10, 1), getIdx(10, 4), getIdx(13, 1), getIdx(13, 4)],
  green: [getIdx(1, 1), getIdx(1, 4), getIdx(4, 1), getIdx(4, 4)],
  yellow: [getIdx(1, 10), getIdx(1, 13), getIdx(4, 10), getIdx(4, 13)],
  blue: [getIdx(10, 10), getIdx(10, 13), getIdx(13, 10), getIdx(13, 13)],
};

const INITIAL_PIECES: Piece[] = (['red', 'green', 'yellow', 'blue'] as PlayerColor[]).flatMap(color => 
  [1, 2, 3, 4].map(i => ({
    id: `${color}-${i}`,
    color,
    position: -1,
    isHome: false
  }))
);

// --- Components ---

export default function App() {
  const [game, setGame] = useState<GameState>({
    pieces: INITIAL_PIECES,
    currentPlayer: 'red',
    diceValue: null,
    isWaitingForRoll: true,
    isWaitingForMove: false,
    status: "Red's turn! Roll the dice.",
    winner: null,
  });

  const nextTurn = useCallback((rolledSix: boolean) => {
    if (rolledSix) {
      setGame(prev => ({
        ...prev,
        isWaitingForRoll: true,
        isWaitingForMove: false,
        status: `${prev.currentPlayer.charAt(0).toUpperCase() + prev.currentPlayer.slice(1)} rolled a 6! Roll again.`
      }));
      return;
    }

    const players: PlayerColor[] = ['red', 'green', 'yellow', 'blue'];
    const currentIndex = players.indexOf(game.currentPlayer);
    const nextPlayer = players[(currentIndex + 1) % 4];

    setGame(prev => ({
      ...prev,
      currentPlayer: nextPlayer,
      isWaitingForRoll: true,
      isWaitingForMove: false,
      diceValue: null,
      status: `${nextPlayer.charAt(0).toUpperCase() + nextPlayer.slice(1)}'s turn! Roll the dice.`
    }));
  }, [game.currentPlayer]);

  const rollDice = () => {
    if (!game.isWaitingForRoll || game.winner) return;

    const value = Math.floor(Math.random() * 6) + 1;
    
    // Check if any move is possible
    const possibleMoves = game.pieces
      .filter(p => p.color === game.currentPlayer)
      .filter(p => {
        if (p.isHome) return false;
        if (p.position === -1) return value === 6;
        return p.position + value < 57;
      });

    if (possibleMoves.length === 0) {
      setGame(prev => ({ ...prev, diceValue: value, isWaitingForRoll: false, status: "No moves possible!" }));
      setTimeout(() => nextTurn(false), 1000);
    } else {
      setGame(prev => ({
        ...prev,
        diceValue: value,
        isWaitingForRoll: false,
        isWaitingForMove: true,
        status: `Rolled a ${value}! Select a piece to move.`
      }));
    }
  };

  const movePiece = (pieceId: string) => {
    if (!game.isWaitingForMove || !game.diceValue) return;

    const piece = game.pieces.find(p => p.id === pieceId);
    if (!piece || piece.color !== game.currentPlayer) return;

    const diceValue = game.diceValue;
    let newPosition = piece.position;

    if (piece.position === -1) {
      if (diceValue === 6) newPosition = 0;
      else return;
    } else {
      newPosition += diceValue;
    }

    if (newPosition > 56) return; // Cannot overshoot home

    const updatedPieces = game.pieces.map(p => {
      if (p.id === pieceId) {
        return { ...p, position: newPosition, isHome: newPosition === 56 };
      }
      
      // Capturing logic
      if (newPosition < 51 && p.color !== piece.color && p.position !== -1) {
        const myGridIdx = PATHS[piece.color][newPosition];
        const otherGridIdx = PATHS[p.color][p.position];
        
        // Safe squares (starting squares are usually safe)
        const safeSquares = [RED_START_INDEX, GREEN_START_INDEX, YELLOW_START_INDEX, BLUE_START_INDEX];
        if (myGridIdx === otherGridIdx && !safeSquares.includes(myGridIdx)) {
          return { ...p, position: -1 };
        }
      }
      return p;
    });

    // Check for winner
    const playerPieces = updatedPieces.filter(p => p.color === game.currentPlayer);
    const allHome = playerPieces.every(p => p.isHome);

    if (allHome) {
      setGame(prev => ({
        ...prev,
        pieces: updatedPieces,
        winner: game.currentPlayer,
        status: `${game.currentPlayer.toUpperCase()} WINS!`
      }));
    } else {
      setGame(prev => ({
        ...prev,
        pieces: updatedPieces,
        isWaitingForMove: false,
      }));
      nextTurn(diceValue === 6);
    }
  };

  const resetGame = () => {
    setGame({
      pieces: INITIAL_PIECES,
      currentPlayer: 'red',
      diceValue: null,
      isWaitingForRoll: true,
      isWaitingForMove: false,
      status: "Red's turn! Roll the dice.",
      winner: null,
    });
  };

  const renderDiceIcon = () => {
    switch (game.diceValue) {
      case 1: return <Dice1 className="w-12 h-12" />;
      case 2: return <Dice2 className="w-12 h-12" />;
      case 3: return <Dice3 className="w-12 h-12" />;
      case 4: return <Dice4 className="w-12 h-12" />;
      case 5: return <Dice5 className="w-12 h-12" />;
      case 6: return <Dice6 className="w-12 h-12" />;
      default: return <div className="w-12 h-12 border-2 border-dashed border-gray-300 rounded-lg flex items-center justify-center text-gray-400">?</div>;
    }
  };

  return (
    <div className="min-h-screen bg-stone-100 flex flex-col items-center justify-center p-4 font-sans">
      <div className="max-w-4xl w-full grid grid-cols-1 md:grid-cols-[1fr_300px] gap-8 items-start">
        
        {/* Ludo Board */}
        <div className="relative aspect-square bg-white shadow-2xl rounded-lg overflow-hidden border-8 border-stone-800 p-1">
          <div className="grid grid-cols-15 grid-rows-15 w-full h-full gap-px bg-stone-300">
            {Array.from({ length: TOTAL_CELLS }).map((_, idx) => {
              const r = Math.floor(idx / GRID_SIZE);
              const c = idx % GRID_SIZE;
              
              let bgColor = 'bg-white';
              
              // Bases
              if (r < 6 && c < 6) bgColor = 'bg-emerald-500';
              if (r < 6 && c > 8) bgColor = 'bg-amber-400';
              if (r > 8 && c < 6) bgColor = 'bg-rose-500';
              if (r > 8 && c > 8) bgColor = 'bg-sky-500';
              
              // Home Area
              if (r >= 6 && r <= 8 && c >= 6 && c <= 8) {
                if (r === 7 && c === 7) bgColor = 'bg-stone-800';
                else if (r === 6 && c === 7) bgColor = 'bg-amber-400';
                else if (r === 8 && c === 7) bgColor = 'bg-rose-500';
                else if (r === 7 && c === 6) bgColor = 'bg-emerald-500';
                else if (r === 7 && c === 8) bgColor = 'bg-sky-500';
                else bgColor = 'bg-stone-200';
              }

              // Home Stretches
              if (r === 7 && c > 0 && c < 7) bgColor = 'bg-rose-100';
              if (r === 7 && c > 7 && c < 14) bgColor = 'bg-sky-100';
              if (c === 7 && r > 0 && r < 7) bgColor = 'bg-amber-100';
              if (c === 7 && r > 7 && r < 14) bgColor = 'bg-rose-100'; // Wait, Red is bottom-left, Blue bottom-right
              
              // Correcting home stretch colors
              if (r === 7 && c >= 1 && c <= 6) bgColor = 'bg-rose-100'; // Red
              if (c === 7 && r >= 1 && r <= 6) bgColor = 'bg-amber-100'; // Yellow
              if (r === 7 && c >= 8 && c <= 13) bgColor = 'bg-sky-100'; // Blue
              if (c === 7 && r >= 8 && r <= 13) bgColor = 'bg-rose-100'; // Red vertical? No.
              
              // Let's simplify:
              // Red (Bottom-Left): Row 9-14, Col 0-5. Path starts at (8,1). Home stretch (7, 1-6)
              // Green (Top-Left): Row 0-5, Col 0-5. Path starts at (1,6). Home stretch (1-6, 7)
              // Yellow (Top-Right): Row 0-5, Col 9-14. Path starts at (6,13). Home stretch (7, 8-13)
              // Blue (Bottom-Right): Row 9-14, Col 9-14. Path starts at (13,8). Home stretch (8-13, 7)

              // Red Home Stretch
              if (r === 7 && c >= 1 && c <= 6) bgColor = 'bg-rose-100';
              // Green Home Stretch
              if (c === 7 && r >= 1 && r <= 6) bgColor = 'bg-emerald-100';
              // Yellow Home Stretch
              if (r === 7 && c >= 8 && c <= 13) bgColor = 'bg-amber-100';
              // Blue Home Stretch
              if (c === 7 && r >= 8 && r <= 13) bgColor = 'bg-sky-100';

              // Starting Squares
              if (idx === RED_START_INDEX) bgColor = 'bg-rose-500';
              if (idx === GREEN_START_INDEX) bgColor = 'bg-emerald-500';
              if (idx === YELLOW_START_INDEX) bgColor = 'bg-amber-400';
              if (idx === BLUE_START_INDEX) bgColor = 'bg-sky-500';

              return (
                <div 
                  key={idx} 
                  id={`cell-${idx}`}
                  className={`relative flex items-center justify-center ${bgColor} transition-colors duration-300`}
                >
                  {/* Grid Index (Debug) */}
                  {/* <span className="absolute text-[6px] top-0 left-0 opacity-20">{idx}</span> */}
                </div>
              );
            })}
          </div>

          {/* Pieces */}
          <AnimatePresence>
            {game.pieces.map((piece) => {
              const gridIdx = piece.position === -1 
                ? BASE_POSITIONS[piece.color][parseInt(piece.id.split('-')[1]) - 1]
                : PATHS[piece.color][piece.position];
              
              const r = Math.floor(gridIdx / GRID_SIZE);
              const c = gridIdx % GRID_SIZE;

              const isSelectable = game.isWaitingForMove && piece.color === game.currentPlayer && !piece.isHome && (
                piece.position === -1 ? game.diceValue === 6 : piece.position + (game.diceValue || 0) <= 56
              );

              return (
                <motion.div
                  key={piece.id}
                  layoutId={piece.id}
                  initial={false}
                  animate={{
                    top: `${(r / GRID_SIZE) * 100}%`,
                    left: `${(c / GRID_SIZE) * 100}%`,
                    scale: isSelectable ? 1.2 : 1,
                  }}
                  transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                  className={`absolute w-[6.66%] h-[6.66%] flex items-center justify-center z-10 p-0.5 pointer-events-none`}
                >
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      movePiece(piece.id);
                    }}
                    disabled={!isSelectable}
                    className={`
                      w-full h-full rounded-full shadow-lg border-2 border-white/50 pointer-events-auto
                      ${piece.color === 'red' ? 'bg-rose-600' : ''}
                      ${piece.color === 'green' ? 'bg-emerald-600' : ''}
                      ${piece.color === 'yellow' ? 'bg-amber-500' : ''}
                      ${piece.color === 'blue' ? 'bg-sky-600' : ''}
                      ${isSelectable ? 'cursor-pointer ring-4 ring-white animate-pulse' : 'cursor-default'}
                    `}
                  />
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        {/* Controls & Info */}
        <div className="flex flex-col gap-6 bg-white p-6 rounded-2xl shadow-xl border border-stone-200">
          <div className="space-y-2">
            <h1 className="text-3xl font-black tracking-tighter text-stone-800 italic">LUDO MASTER</h1>
            <p className="text-stone-500 text-sm font-medium uppercase tracking-widest">Standard 15x15 Rules</p>
          </div>

          <div className="flex items-center gap-4 p-4 bg-stone-50 rounded-xl border border-stone-100">
            <div className={`w-4 h-4 rounded-full ${
              game.currentPlayer === 'red' ? 'bg-rose-500' : 
              game.currentPlayer === 'green' ? 'bg-emerald-500' : 
              game.currentPlayer === 'yellow' ? 'bg-amber-400' : 'bg-sky-500'
            }`} />
            <span className="font-bold text-stone-700 uppercase tracking-tight">
              {game.currentPlayer}'s Turn
            </span>
          </div>

          <div className="flex flex-col items-center gap-4 py-8 bg-stone-50 rounded-2xl border-2 border-dashed border-stone-200">
            <div className="text-stone-800">
              {renderDiceIcon()}
            </div>
            <button
              onClick={rollDice}
              disabled={!game.isWaitingForRoll || !!game.winner}
              className={`
                px-8 py-3 rounded-xl font-bold text-white shadow-lg transition-all
                ${game.isWaitingForRoll && !game.winner 
                  ? 'bg-stone-800 hover:bg-stone-700 active:scale-95 cursor-pointer' 
                  : 'bg-stone-300 cursor-not-allowed'}
              `}
            >
              ROLL DICE
            </button>
          </div>

          <div className="p-4 bg-stone-800 rounded-xl text-white text-center font-medium min-h-[60px] flex items-center justify-center">
            {game.status}
          </div>

          {game.winner && (
            <div className="p-6 bg-emerald-50 border-2 border-emerald-200 rounded-2xl text-center">
              <h2 className="text-2xl font-black text-emerald-800 mb-4 uppercase tracking-tighter">
                {game.winner} Wins!
              </h2>
              <button
                onClick={resetGame}
                className="flex items-center justify-center gap-2 w-full py-3 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-colors"
              >
                <RotateCcw className="w-5 h-5" />
                PLAY AGAIN
              </button>
            </div>
          )}

          <div className="mt-auto pt-6 border-t border-stone-100">
            <div className="grid grid-cols-2 gap-2">
              {(['red', 'green', 'yellow', 'blue'] as PlayerColor[]).map(color => {
                const homeCount = game.pieces.filter(p => p.color === color && p.isHome).length;
                return (
                  <div key={color} className="flex items-center justify-between p-2 bg-stone-50 rounded-lg">
                    <div className="flex items-center gap-2">
                      <div className={`w-3 h-3 rounded-full ${
                        color === 'red' ? 'bg-rose-500' : 
                        color === 'green' ? 'bg-emerald-500' : 
                        color === 'yellow' ? 'bg-amber-400' : 'bg-sky-500'
                      }`} />
                      <span className="text-xs font-bold text-stone-600 uppercase">{color}</span>
                    </div>
                    <span className="text-xs font-black text-stone-400">{homeCount}/4</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
