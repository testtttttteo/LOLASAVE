# Rama «overhaul» — TREELINE V22.1 (22-12-2026) · EN LIVE

Seba (22-12): «crear una nueva rama en LOLASAVE y hacerle un overhaul al juego completo, incluso una canción 8 bit al menú inicial, tomando todo lo que existe hasta ahora». Sale de V20.5 (main `1cefea4`). (C) = propuesta de Claude.

**Desde la V21.8 el overhaul es la versión live** (Seba 22-12: «lo tomaremos como la versión live»).
- `main` = overhaul V21.8 en adelante. `overhaul` se conserva.
- **Live anterior guardado:** V20.5, commit `1cefea4`, rama `respaldo-live-v20.5`.
- **Para volver atrás:** en `main`, traer `index.html` y `manifest.webmanifest` desde `respaldo-live-v20.5` y subir ese commit (no se borra historia).
- Este documento es la lista de diferencias entre V20.5 y el overhaul.

## V22.1 — Seba (22-12, noche), directo en `main`
- Seba: Ash y Driiar «quedaron muy brillantes, se pierde un poco de diseño»; comparó con Argus y Xerxius. Maidas y Su'rulfar están bien y no se tocan.
- **Regla de color (C):** base oscura o media y un solo punto brillante por héroe, el que cuenta quién es. Color: como Argus y Xerxius. Tamaño: como Fatum.
- Mismo tamaño y mismas poses, solo color y sombra: Ash (piel de bronce, brilla el fuego), Driiar (cuero, musgo y corteza; barba más corta), Nephilim, Monh (lino con sombra), Biteroi (bata blanca sucia), Parts (hueso viejo en la hombrera, brazo de carne más oscuro) y el Yeti de Anya (sombra fría).
- **Próximo, por aprobar:** unificar a los 44 héroes que faltan, con una tanda piloto de Lire, Vatrius, Gaia, Tenebris, Kiro y Trelgon.
- Los compositores de sprites (Python) quedaron en el repo, en `src/sprites/`; `exporta3.py` pasa los modelos al juego.

## V22.0 — Seba (22-12), directo en `main`
- **Inicio en horizontal:** cabe entero sin deslizar, contando los bordes del iPhone (antes no se probaba con ellos). Logo y botones más bajos, los de madera en una fila, menú 14 px a la derecha. Probar siempre con `ov/ini.js`, que simula esos bordes.
- **X de cerrar** en rojo (draft, fichas, sala).
- **Asedio, cuerpo de la caja** 10% más chico que el dibujo (`AS.caja.cuerpo = 0.9`).
- **Vario, Polvo de estrellas** alcanza la caja: además del cuerpo más chico, 4 unidades más de alcance solo contra la caja (C). Medido: 99 de daño pegado a ella (antes 0). Kiro, Corte de cimitarra (`tajoKiro`): de 0 a 41. `ov/toca.js` mide todas las habilidades contra la caja.

## V21.9 — Seba (22-12), directo en `main`
- **Salas en Competitivo:** sin elegir roles (`ROLES_EN_SALA = false` en config.js; el código queda guardado). El draft bloquea las categorías que ya tomaron tus aliados.
- **Mina, quién cruza el barranco (decidido por Seba):** cruzan los que vuelan, saltan o se teletransportan. No cruzan Takichi (Sablazo), Vatrius (Estocada, ida y vuelta), Azka (Iai) ni Reuk (Juicio errante): se frenan en el borde y su daño también llega solo hasta ahí (C) (`frenaSuelo`). Tampoco el túnel de Ikik.
- **Inicio:** los botones de abajo son tablas de madera con veta e ícono (textura dibujada una vez, `--tabla`).

## V21.8 — Seba (22-12)
- **Mina:** dos puentes colgantes, este y oeste (en espejo), además del central de los rieles. Contador en el piso, al centro, para el siguiente carro. Parts cruza el barranco con el Gancho si se engancha a algo del otro lado. El túnel de Ikik no lo cruza.
- **Sin mensajes bajo el reloj**, en todos los mapas; quedan los cuadritos de círculos y altares. En muerte súbita el reloj se pone rojo (C). En la Fortaleza ya no se anuncia de qué lado sale el campamento.
- Quién cruza el barranco: ver V21.9.
- **Rendimiento** (pedido fijo de Seba: revisarlo siempre):
  - `render-guardado.js`: armas y adornos que se pintaban punto por punto ahora se dibujan una vez (aro de equipo, espada de Reuk, lanza de Legios, revólver de Miller, tonel y botella de Ton, estrellas, huesos, rombos, calavera, íconos de estado, orbe de Hamsa, faroles). La vida sobre la cabeza se arma cifra por cifra.
  - Rectángulos por cuadro en 5v5: de unos 1.900 a entre 700 y 1.100. Tiempo de dibujo: de 2,0 a 1,45 ms.
  - Topes: textos 400, llamas 1.400 (sueltan el tercio más viejo), lista de muertes una por jugador, posiciones de invocaciones muertas se limpian cada 5 s.
  - 10 min de 5v5: memoria estable en 17–19 MB. 7 partidas seguidas: sin temporizadores ni escuchas que se acumulen.
  - Si un dibujo falla, se pierde ese cuadro; antes se congelaba la pantalla para siempre.
  - Herramientas: `ov/fuga.js` (acumulación), `ov/quien.js` (quién dibuja de más), `ov/velo.js` (comparar versiones), `ov/seguidas.js`, `ov/spr.js` (todos los héroes).

## V21.7 — Seba (22-12)
- **Mina:** cuando el carro entra a la base enemiga ya nadie lo frena ni lo empuja; sigue solo hasta la caja. (C): entra al pasar el portón (`entrada` 345 de 436) y avanza a 40/s (`lanzado`), unos 2,3 s. Bots (7 partidas): 6 terminan por caja (antes 3), 0 a 4 explosiones (antes 0 a 2), 2,8 a 10 min.
- **Parts:** el Gancho aturde 0,75 s en radio mediano al llegar; radio 100 (C). Animación nueva del básico: alterna guantelete y brazo cosido, con poses hacia los lados, arriba y abajo. Antes no se veía porque la animación genérica le pisaba la suya; Zinro tenía el mismo error y su cuchillada quedó arreglada.
- **Ajustes:** «Vida y estados arriba» (Sí/No, encendido de fábrica (C)): barra de vida arriba a la derecha y debajo qué te pasa (Aturdido, Confundido…, máx. 4; primero los que quitan el control).
- **Ajustes en PC:** teclas configurables (`AJUSTES.teclas`, `accionTecla` en input.js). Si la tecla ya se usaba, se intercambian. Las alternativas antiguas sirven mientras no estén asignadas a otra cosa.

## V21.6 — Mapa «Mina» para Asedio (Seba 22-12)
**De Seba:** 10% más chico que la Fortaleza, sin campamentos, mina con barranco y puentes colgantes que bloquea un solo camino. Objetivo: carro con dinamita que se empuja parándose cerca; 1 héroe lento, 2 un poco más, 3 más rápido; un rival en el radio lo frena; si llega a la caja le quita 30% (sin contar la resistencia del 33%); si nadie lo empuja en 5 s, retrocede hasta el medio.
**(C):** radio 684. Barranco a lo ancho: puente del centro (rieles), puente colgante al este, puente del oeste cortado. Frena cuerpos, no balas; lo cruzan los que ya pasan muros (Rasho, jetpack, túnel de Ikik, bola de Argus). Radio de empuje 85; velocidad 20 / 29 / 38 por segundo (22, 15 y 11,5 s del medio a la caja); vuelve a 24 por segundo; 30% de la vida **total**; el siguiente carro sale 20 s después. Puerta de vigas y peñones frente a cada caja; hongos gigantes que tapan como árboles. Flecha en el borde cuando el carro no se ve.
**Medido con bots:** 3v3 entre 7,9 y 10 min; 5v5 entre 5,6 y 10; 0 a 2 explosiones por partida. Más largo que la Fortaleza (4 a 7 min): los bots pasan mucho rato peleando el carro. Si a personas les pasa igual, subir velocidad o bajar vida de la caja.
**Archivos:** `mina.js` (reglas, choque, bots; números en `MINA`), `render-mina.js`. `esAsedio(mapa)` = Fortaleza o Mina.

## V21.5 — Seba (22-12)
- Quitado: el control repetido ya **no** dura la mitad.

## V21.4 — respuestas de Seba (22-12)
- Parts desarmado e Ikik hecho ratas: no capturan, no disputan y **botan la bandera**. Tragado por Parts: no captura ni disputa; si lleva la bandera la conserva, pero el medidor no suma mientras está adentro.
- La kill de Parts desarmado (y de las ratas de Ikik) es **de quien remata**.
- Al morir se pierde lo juntado para la pasiva (las recargas siguen corriendo; el maná de Argus no cambia).
- **Biteroi, pasiva «Mezcla inflamable» (nombre C):** cada 4.ª bomba del básico deja fuego 2 s que quema 20 en total (4 golpes de 5) (C: total, no por segundo). La bomba de la mano se pone al rojo cuando toca.
- Íconos al costado para confundido, dormido, oro, congelado, atado, inmovilizado, tragado, etc. (`ESTADOS_NUEVOS`).
- Ficha: solo la categoría; sin tabla de duelos (`matchups.js` queda en src, fuera del juego).
- Selección de héroe entera en horizontal, también en 5v5.
- **No cambiar por ahora (Seba):** vida de invocaciones, regeneración, pasivas débiles, pasivas con azar, portales de Henrik, Kaio K.O., Gran bombazo, vida de Ton, equilibrio de casas, tutorial.
- **Lo siguiente:** otro mapa para Asedio, «pero no lo haremos aún».
- **Dirección (Seba):** «quiero que haya más dinamismo y momentos de equipo». Propuestas de Claude enviadas, por elegir.

### Nombres repetidos (en el código son distintos)
| Nombre | Clave |
|---|---|
| Lluvia de estrellas | Gaia `lluviaEstrellas` · Eliza `estrellasEliza` |
| Último aliento | Kazaro `ultimoAliento` · Hazak `estallidoHazak` |
| Estocada | Vatrius `estocada` · Rin `estocadaRin` |

## V21.3 — Seba (22-12)
- **Pasivas con indicador (`pasivas.js`):** casilla fija al costado para tu héroe: cuenta (2/3), segundos de recarga, borde dorado si está lista o activa. Viaja en el último número del snapshot. Biteroi es el único sin pasiva.
- **Parts, errores arreglados:** corría porque el tragado seguía empujando con el cuerpo (con un tercero encima llegaba a más de 1000 de velocidad; normal 115). La X cancelaba el Rearmado (volvía con 1 de vida y sin partes) y dejaba escapar al tragado.
- **Parts, pasiva probada:** 50% con las 4 partes, 40/30/20% si faltan 1/2/3, muere si no llega ninguna o cae la central, 45 s de recarga, unos 3 s en rearmarse.
- **Parts r3:** modelo nuevo (torso gris cosido, brazo de ogro, guantelete azul con hombrera de calavera, pierna verde con bota, pata de palo, máscara con clavo). Las partes sueltas son las del modelo.
- **Nephilim:** Seba: «sí puede ser más grande, debe dar aura de poder». Astas de oro, barba, armadura dorada, capa; columna de luz, círculo de runas y brasas; alas más grandes.
- **Menú horizontal:** las secciones van centradas sobre la fogata; Colección con las 3 casas lado a lado, ficha en 2 columnas.
- Textos de estados corregidos (Sed de sangre 6% de la máxima, Regeneración bestial 7, Lámpara de mina 25%).

## V21.2 — respuesta de Seba (22-12)
- «Se alejaron mucho de lo que era; el principal punto es la escala, son muy grandes». **Regla: los modelos nuevos de héroes van a la escala de Fatum (unos 22 × 24 px con contorno).** Los tanques pueden ser más grandes: Su'rulfar «quedó perfecto» y no se toca.
- Maidas, Monh y Ash redibujados a esa escala con el mismo diseño. Biteroi, Driiar y el Nephilim también (C: tenían el mismo problema).
- Maidas: mago viejo, pelo, cejas y barba blancos.
- Dragón de Maidas nuevo: 64 × 52 px (antes 32 × 17), cuernos, cuello con púas, vientre dorado, seis cuadros de aleteo, abre la boca al echar fuego y el fuego sale de ahí. Solo cambia el dibujo; mismos números.

## V21.1 — pedido de Seba (22-12), commit `0d05bca`
- **Asedio, caja:** sin escudos. Con 33% de vida o menos resiste 25% del daño; si las dos cajas están en 33% o menos, ninguna resiste. Se ve como placas de acero que giran alrededor de la caja (C). Vale para todo el daño, también el de las habilidades de porcentaje (90 → 67,5).
- **Reaparición más corta del que va perdiendo:** quitada «por ahora».
- **Ajustes (`ajustes.js`):** música y efectos por separado (0–100%), sensibilidad al apuntar (50–200%: con 200% basta arrastrar la mitad), botones a la izquierda o derecha (el joystick se va al otro lado) y tamaño de los botones (70–140%). Se abre desde el menú y desde la pausa; el invitado online tiene la ruedita en el lugar de la pausa. Se guarda en el teléfono (`treeline-ajustes`).
- **Una pantalla, sin deslizar:** crear partida con bots y la sala online, en vertical y horizontal (probado en tamaños de iPhone 12 y SE). En la sala, azules a la izquierda y rojos a la derecha.
- **Modelos nuevos (`render-clasicos.js`):** Su'rulfar (oso con joroba, melena y cinturón; brazos arriba en el Terremoto, bola nueva en Mayhem), Maidas (báculo con gema), Monh (capucha, cruz dorada, cayado con farol), Biteroi (calvo, quemado, antiparras, bata, mochila cohete), Ash (melena de fuego viva, golpe, golpe y patada), Driiar (astas, barba, capa de hojas, halabarda) y su Nephilim (halo, armadura dorada). Solo se mueven los pies al caminar; parpadean; gesto al lanzar. Todo son imágenes guardadas.
- **Yeti de Anya:** bestia de montaña con cuernos de carnero, cara de cuero, hocico, colmillos y pelaje largo.
- **Pendiente:** Seba tiene referencias para algunos héroes antiguos; faltan Gaia, Vatrius, Fatum, Tenebris, Shai, Jürgen, Rasho, Takichi, Lire, Vario, Kiro, Ora, Zeal, Aldor, Lei, Trelgon, Rin, Bambaa, Æthar.

## V21.0
### Reglas (`overhaul.js`, números en `CONFIG.OVERHAUL`) (C)
- +10% de vida a todos los héroes (redondeada a 5).
- (Quitado en V21.5) Control repetido a la mitad.
- Asedio: un solo campamento a la vez, alternando de lado. El primero a 0:45; el siguiente, 75 s después de que toman el anterior. El marcador dice lado y segundos. Caja 4500.

### Imagen
- Menú: escena al anochecer con fogata y 6 héroes al azar, logo donde la I es un pino.
- Estilo nuevo en todas las pantallas (`overhaul.css`). Claro: piso nuevo. Luz y partículas por mapa (`ambiente.js`). Sin temblor de cámara.
- Los bots van sin nombre sobre la cabeza.

### Música (`musica.js`)
- Original, en vivo con Web Audio, sin archivos: menú, selección y combate (se acelera en el último minuto).

## Técnico
- La rama trae los módulos en `src/`; `src/construir.sh salida.html` arma el juego.
- Prefijo de salas online propio (`treeline-v21-`): no se cruza con el live.

## Medido con bots (una partida cada una)
- V21.1 — Asedio 3v3: 4,5 y 3,7 min; 5v5: 3,5 (V21.0: 6,2, 4,4 y 7,5; muestra chica). Claro 3v3: 6,0. Volcán 2v2: 3,4. Cumbre: 8,7. Santuario: 3,3.
- Dibujo 1,8 ms por cuadro (V20.5: 1,65 en la misma prueba).
- Sin probar: online entre dos teléfonos, iPhone real, y cómo suena la música al oído.
