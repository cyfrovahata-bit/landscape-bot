type Choice = { id: string; label: string; selected?: boolean };

let activeDialog: HTMLDialogElement | null = null;

export function dismissCompactDialog(): boolean {
  if (!activeDialog?.open) return false;
  activeDialog.close();
  return true;
}

export function showCompactDialog(
  title: string,
  choices: Choice[],
  { message, list = false, cancelLabel }: { message?: string; list?: boolean; cancelLabel?: string } = {},
): Promise<string | null> | undefined {
  if (!document.createElement("dialog").showModal) return undefined;
  if (activeDialog) return Promise.resolve(null);

  const dialog = document.createElement("dialog");
  dialog.className = "compact-dialog design-controls";
  dialog.setAttribute("aria-label", title);
  const panel = document.createElement("div");
  panel.className = "compact-dialog-panel design-surface";
  const heading = document.createElement("h2");
  heading.textContent = title;
  panel.append(heading);
  if (message) {
    const description = document.createElement("p");
    description.className = "hint";
    description.textContent = message;
    panel.append(description);
  }
  const actions = document.createElement("div");
  actions.className = list ? "compact-dialog-list list" : "compact-dialog-actions";
  panel.append(actions);
  const buttons = cancelLabel ? [...choices, { id: "", label: cancelLabel }] : choices;
  for (const choice of buttons) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = list ? "cell" : "chip design-action";
    button.textContent = choice.label;
    if (choice.selected) {
      button.classList.add("selected");
      button.setAttribute("aria-pressed", "true");
    }
    button.onclick = () => dialog.close(choice.id);
    actions.append(button);
  }
  dialog.append(panel);
  document.body.append(dialog);
  try {
    dialog.showModal();
    activeDialog = dialog;
  } catch {
    dialog.remove();
    return undefined;
  }
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      activeDialog = null;
      dialog.remove();
      resolve(dialog.returnValue || null);
    }, { once: true });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    if (cancelLabel && !list && actions.lastElementChild instanceof HTMLElement) actions.lastElementChild.focus();
  });
}
