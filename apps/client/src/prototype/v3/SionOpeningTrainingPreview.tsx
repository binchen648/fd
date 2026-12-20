import { useState } from 'react';
import { createPortal } from 'react-dom';
import { FdImage } from '../../components/FdImage';
import type { SionOpeningTrainingPreview as Preview } from '../../state/sion-training-display';
import { TableDialog } from './TableAccess';

export function SionOpeningTrainingPreview({preview}: {preview:Preview}) {
  const [open,setOpen]=useState(false);
  const close=()=>setOpen(false);
  return <>
    <button type="button" className="v3-ability-window__source" onClick={()=>setOpen(true)}>
      {preview.imageUrl && <FdImage src={preview.imageUrl} alt="" className="v3-ability-window__source-thumb" />}
      查看《{preview.name}》效果
    </button>
    {open && createPortal(<TableDialog label={`检视卡牌：${preview.name}`} close={close}>
      <div className="v3-inspector-card" onClick={event=>event.stopPropagation()}>
        <button type="button" className="v3-inspector-card__close" aria-label="关闭卡牌检视" onClick={close}>×</button>
        {preview.imageUrl && <div className="v3-inspector-card__media">
          <FdImage src={preview.imageUrl} alt={preview.name} className="v3-inspector-card__art v3-f05d-contain-art" />
        </div>}
        <div className="v3-inspector-card__details v3-f05d-inspector-scroll" role="region" aria-label="卡牌说明" tabIndex={0}>
          <h3 className="v3-inspector-card__title">{preview.name}</h3>
          <p className="v3-inspector-card__rules">{preview.rulesZh}</p>
        </div>
      </div>
    </TableDialog>,document.body)}
  </>;
}
