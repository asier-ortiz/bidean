/**
 * MapLibre's own words, in the page's language: they come in English otherwise ("Use two fingers to
 * move the map", "Zoom in"), whatever the page's. Two of them are never seen, only heard by whoever
 * uses a screen reader: the name of the map itself, which the keyboard stops at, and that of the
 * button that closes what a mark on it opens.
 */
export function mapStrings(): Record<string, string> {
  return {
    'Map.Title': $localize`:@@map.title:Mapa`,
    'Popup.Close': $localize`:@@map.close:Cerrar`,
    'CooperativeGesturesHandler.MobileHelpText': $localize`:@@map.twoFingers:Usa dos dedos para mover el mapa`,
    'CooperativeGesturesHandler.WindowsHelpText': $localize`:@@map.ctrlScroll:Usa Ctrl y la rueda del ratón para acercar el mapa`,
    'CooperativeGesturesHandler.MacHelpText': $localize`:@@map.cmdScroll:Usa ⌘ y la rueda del ratón para acercar el mapa`,
    'NavigationControl.ZoomIn': $localize`:@@map.zoomIn:Acercar`,
    'NavigationControl.ZoomOut': $localize`:@@map.zoomOut:Alejar`,
    'NavigationControl.ResetBearing': $localize`:@@map.north:Orientar al norte`,
    'FullscreenControl.Enter': $localize`:@@map.fullscreen:Ver el mapa a pantalla completa`,
    'FullscreenControl.Exit': $localize`:@@map.fullscreenExit:Salir de la pantalla completa`,
  };
}
