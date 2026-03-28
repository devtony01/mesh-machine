import { useUiStore } from 'pages/studio/stores';
import Convert from './components/Convert';
import Rig from './components/Rig';
import ThreeD from './components/Three-D';

const Workspace = () => {
  const workspace = useUiStore((state) => state.workspace);

  if (workspace === 'convert') return <Convert />;
  if (workspace === 'three-d') return <ThreeD />;

  return <Rig />;
};

export default Workspace;
