/**
 * MapLibre's own words, in the page's language: they come in English otherwise ("Use two fingers to
 * move the map", "Zoom in"), whatever the page's.
 */
export function mapStrings(): Record<string, string> {
  return {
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
