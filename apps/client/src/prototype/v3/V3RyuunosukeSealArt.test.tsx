import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { InspectableCard } from '../../state/playtest-fixture-loader';
import { V3RyuunosukeSealArt } from './V3RyuunosukeSealArt';

it('renders one projected original only for the authorized owner seal row',()=>{
  const imageUrl='/assets/fd/real/chm-used/masters/master-ryuunosuke/03.png';
  const card={instanceId:'p1-native-seal',definitionId:'master.ryuunosuke.command-spell',name:'令咒',
    ownerLabel:'你',visibility:'仅本人',cardType:'令咒',zone:'skill',imageUrl} as InspectableCard;
  const {rerender}=render(<V3RyuunosukeSealArt card={card} viewerId="p1" ownSeal />);
  expect(screen.getAllByRole('img')).toHaveLength(1);
  expect(screen.getByAltText('雨生龙之介令咒原图')).toHaveAttribute('src',imageUrl);
  for(const [face,viewerId,ownSeal] of [
    [card,'p2',false],
    [card,undefined,false],
    [{...card,ownerLabel:'p2'},'p1',true],
    [{...card,visibility:'暗置'},'p1',true],
    [{...card,imageUrl:undefined},'p1',true],
    [{...card,definitionId:'master.other.command-spell'},'p1',true],
  ] as const){
    rerender(<V3RyuunosukeSealArt card={face as InspectableCard} viewerId={viewerId} ownSeal={ownSeal} />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  }
});
