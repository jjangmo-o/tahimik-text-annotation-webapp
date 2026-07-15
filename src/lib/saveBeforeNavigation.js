export async function saveBeforeNavigation(saveCurrent, navigate) {
  const value = await saveCurrent();
  if (!value) return { moved: false };
  navigate();
  return { moved: true, value };
}
