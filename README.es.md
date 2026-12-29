# Gentle Shell Command Code Usage

[English](README.md)

Extensión independiente y de solo lectura que integra las cuotas de 5 horas y semanales de Command Code en los indicadores nativos de Gentle Shell y GPUI.

## Instalación

Requisitos: Gentle Shell 5.6.1 (contrato revisado en esa versión), Node.js 22.19 o superior, un proveedor Command Code instalado y una clave de API autorizada en un plan con acceso a API (GOAT o superior).

```sh
gentle-shell install git:github.com/rsancheza97/gentle-shell-commandcode-usage
```

Reinicia Gentle Shell o el backend de GPUI, selecciona un modelo de Command Code y abre `/gentle:usage`. Pulsa `r` para actualizar. En GPUI, consulta el indicador de límites del plan y la pantalla de uso. La extensión no instala modelos ni reemplaza al proveedor.

Funciona a nivel de contrato con los IDs `command-code` (proveedor oficial) y `commandcode` (proveedores comunitarios). Utiliza la clave resuelta por el proveedor o, cuando no existe o es ficticia, una de las variables de entorno `COMMAND_CODE_API_KEY`, `CMD_API_KEY` o `COMMANDCODE_API_KEY`. Configúrala de manera segura en el backend, incluido el remoto. No pegues tu clave en el repositorio ni en incidencias. El plan Go, exclusivo de la CLI, no es compatible.

## Alcance y limitaciones

- Consumo real de ventanas de 5 horas y semanal, con fecha de reinicio si está disponible.
- No se inventa el porcentaje mensual ni se muestran cuotas falsas si falla la consulta.
- Sin widgets propios ni modificaciones a Gentle Shell/GPUI.
- Los endpoints de cuotas no forman parte de una API pública estable documentada; podrían cambiar.
- Gentle Shell 5.6.1 puede activar rutas alternativas al llegar al 100% aunque Command Code permita créditos extra de pago. La extensión no cambia esa política nativa.

Las pruebas automatizadas usan datos simulados. Falta validar con una cuenta autorizada y comprobar la interfaz real de GPUI.

## Desarrollo

```sh
npm ci --ignore-scripts
npm run check
```

Proyecto comunitario no oficial. Licencia MIT.
