const getAccessToken = (): string | null => {
  return localStorage.getItem("accessToken");
};

const setAccessToken = (token: string): void => {
  localStorage.setItem("accessToken", token);
};

const clearAccessToken = (): void => {
  localStorage.removeItem("accessToken");
};

const removeAccessToken = clearAccessToken;

export { getAccessToken, setAccessToken, clearAccessToken, removeAccessToken };
