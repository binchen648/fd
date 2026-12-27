import type { ClientRoomMessage, ServerRoomMessage } from '@fd/rules/match-room-protocol';
import type { MatchRoomProjection } from '@fd/rules/match-room';
import { LocalTraceRecorder, type CapturedPreCommandState } from './local-trace-recorder';
import { defaultTelemetryStorage, type LocalTelemetryStorage } from './telemetry-storage';
import { IndexedDbOutboxSink } from './telemetry-sink';
import { flushTelemetryOutbox } from './telemetry-uploader';

type Pending = { before?: CapturedPreCommandState; servantId?: string };

// Observe the existing restricted projection only. No command is sent from this sidecar.
export class RemoteTelemetry {
  private chain = Promise.resolve();
  private pending = new Map<string,Pending>();
  private recorder?: LocalTraceRecorder;
  private previous?: MatchRoomProjection;
  private identity?: string;
  private draftKey?: string;
  private version = -1;
  private finished = false;

  constructor(private roomId:string, private clientId:string,
    private storage:LocalTelemetryStorage = defaultTelemetryStorage) {}

  idle() { return this.chain; }

  private clear() {
    this.pending.clear();
    this.recorder = undefined;
    this.previous = undefined;
    this.identity = undefined;
    this.draftKey = undefined;
    this.version = -1;
    this.finished = false;
  }

  disconnect() {
    this.chain = this.chain.then(()=>this.pending.clear());
  }

  sent(message:ClientRoomMessage) {
    const id=message.requestId;
    if(!id) return;
    this.chain=this.chain.then(()=>{
      const view=this.previous;
      if(!this.recorder || !view || this.finished || this.pending.has(id)) return;
      if(this.pending.size>=32) this.pending.clear();
      if(message.type==='client:draft_pick_servant' && view.status==='draft') {
        this.pending.set(id,{servantId:message.servantId});
      } else if((message.type==='client:dispatch_command'||message.type==='client:end_turn') &&
          view.status==='running' && view.match?.view.revision===message.expectedRevision) {
        const command=message.type==='client:end_turn'?{type:'pass_turn' as const}:message.command;
        const before=this.recorder.captureBeforeCommand(view,command);
        if(before) this.pending.set(id,{before});
      }
    }).catch(()=>this.clear());
  }

  receive(message:ServerRoomMessage) {
    if(message.type==='server:room_event') return;
    this.chain=this.chain.then(async()=>{
      if(message.type==='server:error') {
        if(message.requestId) this.pending.delete(message.requestId);
        return;
      }
      const p=message.projection;
      const {playerId,role,telemetryTraceId:id}=p.viewer;
      if(message.roomId!==this.roomId || p.roomId!==this.roomId || p.viewer.clientId!==this.clientId ||
        role==='spectator' || !playerId || !id ||
        !p.seats.some(s=>s.controller==='human' && s.clientId===this.clientId && s.playerId===playerId)) {
        this.clear();
        return;
      }
      const settings=await this.storage.loadSettings();
      if(settings.onlineRecordEnabled!==true) {
        if(this.draftKey) await this.storage.deleteDraft(this.draftKey);
        this.clear();
        return;
      }
      if(this.identity!==settings.playerStyleId || this.recorder?.currentTraceId!==id) this.clear();
      if(this.finished || message.version<this.version) return;
      // MatchClientState.humanPlayerId is the primary human, not necessarily this socket.
      const view={...p,match:p.match?{...p.match,humanPlayerId:playerId}:null};
      if(!this.recorder) {
        const humans=p.seats.filter(s=>s.controller==='human').length;
        this.identity=settings.playerStyleId;
        this.draftKey='net:'+this.identity+':'+id;
        const draft=await this.storage.loadDraft(this.draftKey);
        if(view.match?.outcome && !draft) return;
        this.recorder=new LocalTraceRecorder({enabled:true,roomId:this.draftKey,traceId:id,
          playerStyleId:this.identity,mode:humans===1?'online_ai':p.seats.some(s=>s.controller==='ai')?'online_mixed':'online_pvp'});
        if(draft && draft.traceId===id && draft.trace.playerStyleId===this.identity && draft.trace.traceId===id) {
          this.recorder.restoreFromDraft(draft,view,true);
        }
      }
      const ack=message.requestId ? this.pending.get(message.requestId) : undefined;
      if(message.requestId) this.pending.delete(message.requestId);
      if(ack?.servantId) this.recorder.recordOwnDraftPick(ack.servantId);
      const priorRound=this.previous?.match?.round;
      this.previous=view;
      this.version=message.version;
      if(!view.match) return;
      const before=ack?.before;
      if(before?.playerId===playerId && before.projection.match &&
          view.match.view.revision>before.projection.match.view.revision) {
        this.recorder.commitAfterCommand(before,view);
      }
      this.recorder.observeProjection(view,Date.now(),priorRound);
      const events=this.recorder.drainEvents();
      const final=events.find(e=>e.kind==='completed');
      if(final?.kind==='completed') {
        this.finished=true;
        this.pending.clear();
        const saved=await new IndexedDbOutboxSink(this.storage).writeCompletedTrace(final.trace,final.draftKey);
        if(saved && settings.onlineUploadEnabled===true) void flushTelemetryOutbox({storage:this.storage});
      } else if(before || !priorRound || priorRound!==view.match.round) {
        const draft=this.recorder.emitDraftSnapshot();
        this.recorder.drainEvents();
        if(draft) await this.storage.saveDraft(draft);
      }
    }).catch(()=>this.clear());
  }
}
