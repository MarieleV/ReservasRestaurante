export type Papel = 'admin' | 'cliente';

/** Quem fez a requisição. O papel vem do banco, nunca do token nem do corpo. */
export type UsuarioAutenticado = { id: number; papel: 'admin' } | { id: number; papel: 'cliente'; clienteId: number };
