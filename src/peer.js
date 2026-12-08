// PeerJS empaquetado desde npm (versión fijada en package.json) en lugar de unpkg.
// El juego usa la global window.Peer (ver peerDisponible() en index.html), igual que
// con el script UMD que se cargaba antes. Solo se usa al crear o unirse a una sala,
// mucho después de que este módulo se ejecuta (los módulos corren antes de DOMContentLoaded).
import { Peer } from 'peerjs';

window.Peer = Peer;
