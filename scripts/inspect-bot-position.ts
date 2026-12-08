import fs from 'node:fs/promises';
import { Chess } from 'chess.js';
import { NodeEngine } from './node-engine';
import { moveProbabilities } from '../src/game/human-bot';
import { botParameters } from '../src/game/bot-config';
const games=JSON.parse(await fs.readFile(process.argv[2] || 'calibration/pilot-1/games.json','utf8'));
const game=games.find((game: {id:string})=>game.id===(process.argv[3] || '2400-0'));
const ply=Number(process.argv[4] || 24), rating=Number(process.argv[5] || 2400);
const board=new Chess(game.initialFen);
for(const move of game.moves.slice(0,ply)) board.move(move);
const engine=new NodeEngine(process.cwd(),4);
try {
const result=await engine.analyze(board.fen(),{nodes:botParameters(rating).nodes,multiPv:10,clearHash:true});
const probabilities=moveProbabilities(board.fen(),result.lines,botParameters(rating),'solid',ply);
console.log({fen:board.fen(),played:game.moves[ply],best:result.bestmove,depth:result.depth});
console.table(result.lines.map(line=>({move:line.pv[0],cp:line.score.cp,depth:line.depth,probability:probabilities.find(p=>p.move===line.pv[0])?.probability})));
for(const move of [result.bestmove,game.moves[ply]]) {
const next=new Chess(board.fen());next.move(move);
const after=await engine.analyze(next.fen(),{nodes:250000,multiPv:2,clearHash:true});
console.log({move,after:after.lines[0].score,depth:after.depth});
}
} finally {engine.dispose();}
