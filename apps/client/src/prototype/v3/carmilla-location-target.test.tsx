import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createMatchRoom } from '@fd/rules/match-room';
import { RemoteMatchRoomClient } from '../../state/match-room-client';
import { V3LiveRuntimeTable } from './V3LiveRuntimeTable';
import { isLocationCandidateFor } from './target-choice-display';

describe('Carmilla deployment location target direct board selection', () => {
  it('uses explicit display metadata before a legacy token but never reinterprets an option', () => {
    const candidate={id:'carmilla-deployment:miyama_town',label:'新都',kind:'location' as const,locationId:'shinto'};
    expect(isLocationCandidateFor(candidate,'miyama_town')).toBe(false);
    expect(isLocationCandidateFor(candidate,'shinto')).toBe(true);
    expect(isLocationCandidateFor({...candidate,kind:'option'},'shinto')).toBe(false);
  });
  it.each([
    { variant: 'legacy prefixed', prefix: 'carmilla-deployment:', structured: false },
    { variant: 'structured Carmilla', prefix: 'carmilla-deployment:', structured: true },
    { variant: 'structured opaque', prefix: 'opaque-choice:', structured: true },
    { variant: 'legacy bare location', prefix: '', structured: false },
  ])('highlights $variant locations and submits the exact candidate ID', ({ prefix, structured }) => {
    const miyamaId=prefix+'miyama_town', shintoId=prefix+'shinto';
    const room = createMatchRoom({
      roomId: 'ROOM-CARMILLA-LOC',
      hostClientId: 'host',
      hostName: '房主',
      seed: 20261225,
    });
    room.selectSeat('host', 1);
    room.manageBotSeat('host', 'fill_all');
    room.startMatch('host');
    const view = structuredClone(room.getProjection('host'));
    const match = view.match!;
    const selfId = view.viewer.playerId!;
    match.priorityPlayerId = selfId;
    match.phase = 'preparation';
    match.directives = [];

    const candidates = [
      'carmilla-deployment:decline',
      miyamaId,
      shintoId,
      ...(structured ? ['foreign-choice:magic_workshop'] : []),
    ];
    const chooseLegal = {
      type: 'choose_target' as const,
      decisionId: 'carmilla-deployment:1:1',
      min: 1,
      max: 1,
      candidates,
    };
    match.view.legalActions = [chooseLegal];
    match.view.pendingDecision = {
      id: chooseLegal.decisionId,
      min: 1,
      max: 1,
      candidates,
    };
    match.interactionWindows = [
      {
        id: chooseLegal.decisionId,
        kind: 'target',
        title: '卡米拉《拷问技术》：选择对手进驻地点',
        controllerId: selfId,
        min: 1,
        max: 1,
        candidates: [
          { id: 'carmilla-deployment:decline', label: '不发动', kind: 'option', ...(structured ? {locationId:'magic_workshop'} : {}) },
          { id: miyamaId, label: '深山町', kind: 'location', ...(structured ? {locationId:'miyama_town'} : {}) },
          { id: shintoId, label: '新都', kind: 'location', ...(structured ? {locationId:'shinto'} : {}) },
          ...(structured ? [{id:'foreign-choice:magic_workshop',label:'非地点令牌',kind:'location' as const}] : []),
        ],
        legalActions: [chooseLegal],
      },
    ];

    const client = new RemoteMatchRoomClient({
      clientId: 'host',
      reconnectToken: '',
      roomId: view.roomId,
      httpBaseUrl: '',
      wsBaseUrl: '',
    });
    client.connected = true;
    client.projection = view;
    const send = vi.spyOn(client, 'send').mockImplementation(() => {});
    vi.spyOn(client, 'subscribe').mockImplementation(() => () => {});

    const { container, unmount } = render(
      <V3LiveRuntimeTable remoteProjection={view} remoteClient={client} />,
    );

    const miyama = container.querySelector<HTMLElement>('.v3-loc-card[data-location-id="miyama_town"]')!;
    const shinto = container.querySelector<HTMLElement>('.v3-loc-card[data-location-id="shinto"]')!;
    const workshop = container.querySelector<HTMLElement>('.v3-loc-card[data-location-id="magic_workshop"]')!;

    // Legal location candidates are highlighted; neither a non-location option carrying metadata nor an unknown legacy prefix makes workshop selectable.
    expect(miyama.getAttribute('data-choice')).toBe('legal');
    expect(shinto.getAttribute('data-choice')).toBe('legal');
    expect(workshop.getAttribute('data-choice')).toBeNull();

    // The location metadata never replaces the opaque candidate ID in a command.
    const miyamaBtn = miyama.querySelector<HTMLButtonElement>('.v3-loc-title-button')!;
    fireEvent.click(miyamaBtn);
    expect(miyama.getAttribute('data-choice')).toBe('selected');

    const confirmBtn = container.querySelector<HTMLButtonElement>('[data-table-submit="choose_target"]')!;
    fireEvent.click(confirmBtn);

    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toMatchObject({
      type: 'client:dispatch_command',
      command: {
        type: 'choose_target',
        decisionId: 'carmilla-deployment:1:1',
        selectedIds: [miyamaId],
      },
    });
    unmount();
  });
});
