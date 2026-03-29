import { useUiStore } from 'pages/studio/stores';
import Rig from './components/Rig';
import ThreeD from './components/Three-D';

const Workspace = () => {
  const workspace = useUiStore((state) => state.workspace);

  if (workspace === 'three-d') return <ThreeD />;

  return <Rig />;
};

export default Workspace;
