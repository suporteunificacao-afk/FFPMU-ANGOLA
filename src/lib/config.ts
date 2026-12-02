export const appConfig = {
  name: "FFPMU Angola",
  description: "Sistema Nacional de Informação, Cadastro e Estatística da Igreja em Angola",
  locale: "pt-AO",
  timezone: "Africa/Luanda",
  currency: "AOA",
};

export const navigation = [
  {
    title: "Visão geral",
    items: [{ label: "Painel nacional", href: "/admin", icon: "layout-dashboard" }],
  },
  {
    title: "Estrutura nacional",
    items: [
      { label: "Províncias e igrejas locais", href: "/admin/organizacao", icon: "network" },
      { label: "Membros", href: "/admin/membros", icon: "users" },
      { label: "Departamentos", href: "/admin/departamentos", icon: "building" },
    ],
  },
  {
    title: "Informação e relatórios",
    items: [
      { label: "Notícias e biblioteca", href: "/admin/conteudos", icon: "megaphone" },
      { label: "Estatísticas e relatórios", href: "/admin/relatorios", icon: "chart-no-axes-combined" },
    ],
  },
  {
    title: "Administração",
    items: [
      { label: "Utilizadores e permissões", href: "/admin/utilizadores", icon: "shield-check" },
    ],
  },
] as const;
