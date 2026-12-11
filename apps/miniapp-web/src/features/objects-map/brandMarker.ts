// Presentation only; creates a fresh DOM node for each AdvancedMarkerElement.
// Location tracking, coordinates and route requests are not touched.
export function brandMarkerContent(draft = false): HTMLElement | undefined {
  if (document.documentElement.dataset.design !== "new") return undefined;
  const host = document.createElement("span");
  host.style.cssText = "display:block;width:31px;height:40px;line-height:0";
  host.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="31" height="40" viewBox="0 0 31 40" aria-hidden="true"><path d="M15.5 1.5C7.7 1.5 1.5 7.7 1.5 15.5C1.5 25 15.5 38 15.5 38S29.5 25 29.5 15.5C29.5 7.7 23.3 1.5 15.5 1.5Z" fill="' + (draft ? '#83ad18' : '#06452e') + '" stroke="white" stroke-width="2"/><circle cx="15.5" cy="15" r="6.5" fill="white"/><path d="M11.5 17.5Q11 11 20 10.5Q19 19 11.5 17.5Z" fill="#83ad18"/></svg>';
  return host;
}
