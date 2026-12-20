async function read(response) {
  if (!response.ok) throw Object.assign(new Error(`Server answered ${response.status}`), { status: response.status });
  return response.json();
}
export const postJson = async (path, data, headers = {}) =>
  read(await fetch(path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(data) }));
export const getJson = async (path, query, headers = {}) =>
  read(await fetch(`${path}?${new URLSearchParams(query)}`, { headers }));
