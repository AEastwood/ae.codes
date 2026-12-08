import { MusicPlayerProvider } from './context/MusicPlayerContext'
import World from './world/World'

// The whole site is my room: walk about, sit at the computer, put Feel Good Inc. on
function App() {
  return (
    <MusicPlayerProvider>
      <World />
    </MusicPlayerProvider>
  )
}

export default App
