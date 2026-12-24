// Tích hợp UI giữa module bằng link: mỗi module tự render trang của mình bên trong <studio-shell>.
export const MODULES = [
  { key: "ideas", label: "Ý tưởng", href: "/ideas/" },
  { key: "projects", label: "Dự án", href: "/projects/" },
  { key: "ai", label: "AI", href: "/ai/" },
] as const;

export const links = {
  idea: (id: string) => `/ideas/${id}`,
  project: (id: string) => `/projects/${id}`,
  run: (id: string) => `/ai/runs/${id}`,
  media: (artifactId: string) => `/ai/media/${artifactId}`,
};
