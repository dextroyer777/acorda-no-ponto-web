/** Centraliza o ponto na parte do mapa que o painel não cobre. */
export function focusOn(map, center, zoom) {
  const mapBox = map.getContainer().getBoundingClientRect()
  const panel = document.querySelector('.panel')?.getBoundingClientRect()
  const besideMap = panel && panel.left > mapBox.left + mapBox.width / 3
  const covered = besideMap ? Math.max(0, mapBox.right - panel.left) : 0
  const shifted = map.project(center, zoom).add([covered / 2, 0])
  map.setView(map.unproject(shifted, zoom), zoom, { animate: true })
}
