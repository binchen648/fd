import { ArcaneTablePage, type ArcaneTablePageProps } from '../components/arcane-table/ArcaneTablePage';
import './MatchTable.css';

export type MatchTableProps = ArcaneTablePageProps;

export default function MatchTable(props: MatchTableProps) {
  return <ArcaneTablePage {...props} />;
}
