export function confirmDiscardChanges(isDirty: boolean, nextAction: string): boolean {
  if (!isDirty) {
    return true;
  }

  return window.confirm(`当前有未保存修改，确认要${nextAction}吗？未保存内容会丢失。`);
}
