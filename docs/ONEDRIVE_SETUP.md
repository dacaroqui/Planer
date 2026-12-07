# Adjuntos de las tareas en OneDrive

Planer guarda los archivos de una tarea en OneDrive o en una biblioteca de SharePoint. La aplicación no pide la contraseña de nadie: usa una aplicación de Microsoft Entra ID con permiso de aplicación. Los archivos quedan en esta carpeta:

`Planer / Equipo / Proyecto / Entregable / id-de-la-tarea / archivo`

Si faltan las variables de entorno, la tarea muestra **Adjuntos aún no configurados** y la subida no se cae con un error 500.

No copie secretos en el chat, en un correo ni en el repositorio. El único lugar del secreto es Vercel, marcado como sensible.

## 1. Registrar la aplicación en Entra ID

1. Entre a [https://entra.microsoft.com](https://entra.microsoft.com) con una cuenta que pueda crear aplicaciones (administrador de aplicaciones o administrador global).
2. Abra **Identidad** → **Aplicaciones** → **Registros de aplicaciones**.
3. Pulse **Nuevo registro**.
4. Nombre: `Planer adjuntos`.
5. Tipos de cuenta admitidos: **Solo las cuentas de este directorio organizativo**.
6. Deje el URI de redirección vacío. Planer no abre una ventana de inicio de sesión de Microsoft para subir archivos.
7. Pulse **Registrar**.
8. En la página de la aplicación, copie y guarde en un lugar temporal:
   - **Id. de aplicación (cliente)**. Será `MS_CLIENT_ID`.
   - **Id. de directorio (inquilino)**. Será `MS_TENANT_ID`.

## 2. Dar permiso de aplicación y el consentimiento del administrador

Planer llama a Microsoft Graph con su propia identidad, no con la de la persona que sube el archivo. Por eso el permiso es de **aplicación**, no delegado.

Tiene dos opciones. Use una.

### Opción A, la más simple: Files.ReadWrite.All

La aplicación puede leer y escribir archivos en las unidades de OneDrive y SharePoint del inquilino. Sirve si el adjunto vive en el OneDrive de una cuenta de servicio o en una biblioteca compartida y el administrador acepta ese alcance.

1. En la aplicación, abra **Permisos de API**.
2. Pulse **Agregar un permiso**.
3. Elija **Microsoft Graph**.
4. Elija **Permisos de aplicación** (no «Permisos delegados»).
5. Busque `Files.ReadWrite.All`, márquelo y pulse **Agregar permisos**.
6. Pulse **Conceder consentimiento de administrador para** su organización y confirme.
7. La columna Estado debe decir **Concedido**.

### Opción B, más cerrada: Sites.Selected

La aplicación solo entra a los sitios que un administrador le señale. No ve el resto de OneDrive.

1. Repita los pasos de la opción A, pero el permiso de aplicación es `Sites.Selected`.
2. Conceda el consentimiento de administrador igual que arriba.
3. Después, un administrador tiene que autorizar el sitio concreto. En [Graph Explorer](https://developer.microsoft.com/graph/graph-explorer), con una cuenta de administrador, envíe:

```http
POST https://graph.microsoft.com/v1.0/sites/{id-del-sitio}/permissions
```

Cuerpo, cambiando el id de la aplicación por el de Planer:

```json
{
  "roles": ["write"],
  "grantedToIdentities": [
    { "application": { "id": "pegue-aqui-el-id-de-aplicacion", "displayName": "Planer adjuntos" } }
  ]
}
```

El id del sitio sale de `GET https://graph.microsoft.com/v1.0/sites/{host}.sharepoint.com:/sites/{nombre-del-sitio}`.

Con `Sites.Selected` use `ONEDRIVE_DRIVE_ID` de la biblioteca de ese sitio. `ONEDRIVE_USER` no basta, porque ese permiso no abre el OneDrive personal de un usuario.

## 3. Crear el secreto

1. En la misma aplicación, abra **Certificados y secretos**.
2. Pulse **Nuevo secreto de cliente**.
3. Descripción: `Planer Vercel`.
4. Expiración: 24 meses, o la que use la organización. Anote la fecha: cuando venza, la subida deja de funcionar hasta crear otro.
5. Pulse **Agregar**.
6. Copie la columna **Valor** en ese momento. Microsoft no lo vuelve a mostrar. Ese valor es `MS_CLIENT_SECRET`.
7. No use la columna **Id. de secreto**. Esa no sirve para entrar.

Si el valor se pierde, cree otro secreto y reemplace el de Vercel. No hace falta borrar la aplicación.

## 4. Obtener el id de la unidad

Hace falta **una** de estas dos cosas: el id de la unidad (`ONEDRIVE_DRIVE_ID`) o el correo de la cuenta dueña (`ONEDRIVE_USER`). Si pone las dos, Planer usa el id.

### Unidad de una persona o de una cuenta de servicio

1. Abra [Graph Explorer](https://developer.microsoft.com/graph/graph-explorer).
2. Inicie sesión con una cuenta del mismo inquilino.
3. En el permiso de esa sesión, consienta `Files.Read` o `Files.Read.All` si el explorador lo pide. Esto es solo para leer el id; no es el permiso de Planer.
4. Ejecute, con el correo real de la cuenta que va a guardar los archivos:

```http
GET https://graph.microsoft.com/v1.0/users/cuenta-de-archivos@cifes.edu.co/drive
```

5. En la respuesta, copie el campo `id`. Es un texto largo que empieza por algo como `b!`. Ese es `ONEDRIVE_DRIVE_ID`.
6. Si prefiere no copiar el id, puede dejar `ONEDRIVE_USER` con ese mismo correo (`cuenta-de-archivos@cifes.edu.co`) y no llenar `ONEDRIVE_DRIVE_ID`. Planer pide el id cada vez que sube. Esta vía pide `Files.ReadWrite.All`, no `Sites.Selected`.

La cuenta tiene que existir y tener OneDrive aprovisionado. Abra OneDrive una vez con esa cuenta si Graph responde que no encuentra la unidad.

### Biblioteca de un sitio de SharePoint

1. En Graph Explorer ejecute:

```http
GET https://graph.microsoft.com/v1.0/sites/cifes.sharepoint.com:/sites/NombreDelSitio
```

Cambie el host y el nombre del sitio por los de su organización.

2. Copie el `id` del sitio.
3. Ejecute:

```http
GET https://graph.microsoft.com/v1.0/sites/{id-del-sitio}/drive
```

4. Copie el `id` de esa respuesta. Ese es `ONEDRIVE_DRIVE_ID`.

## 5. Qué variables poner en Vercel

1. Abra el proyecto de Planer en Vercel.
2. Entre a **Settings** → **Environment Variables**.
3. Agregue estas variables en Production (y en Preview si quiere probar antes):

| Nombre | Valor | Notas |
| --- | --- | --- |
| `MS_TENANT_ID` | Id. de directorio del paso 1 | Texto, no es secreto. |
| `MS_CLIENT_ID` | Id. de aplicación del paso 1 | Texto, no es secreto. |
| `MS_CLIENT_SECRET` | Valor del secreto del paso 3 | Márquela como **Sensitive**. |
| `ONEDRIVE_DRIVE_ID` | Id. de la unidad del paso 4 | Déjela vacía solo si usa la fila de abajo. |
| `ONEDRIVE_USER` | Correo de la cuenta dueña | Solo si no puso el id de la unidad. |
| `ONEDRIVE_ROOT_FOLDER` | `Planer` | Opcional. Si no la pone, la carpeta se llama Planer. |

4. No ponga comillas ni espacios al inicio o al final.
5. Guarde y vuelva a desplegar. Vercel solo aplica las variables en un despliegue nuevo: **Deployments** → el último → **Redeploy**.

Ejemplo de cómo se ven, con valores de mentira:

```text
MS_TENANT_ID=00000000-0000-0000-0000-000000000000
MS_CLIENT_ID=11111111-1111-1111-1111-111111111111
MS_CLIENT_SECRET=valor-que-solo-vive-en-vercel
ONEDRIVE_DRIVE_ID=b!ejemplo-no-usar
ONEDRIVE_ROOT_FOLDER=Planer
```

## 6. Comprobar que quedó bien

1. Entre a Planer con una persona que pueda editar la tarea.
2. Abra la tarea. Donde antes decía que los adjuntos no estaban listos, debe aparecer la zona para soltar el archivo y el botón **Adjuntar**.
3. Suba un PDF o una imagen de prueba.
4. En OneDrive, abra la cuenta o el sitio del paso 4. El archivo debe estar en `Planer / nombre-del-equipo / nombre-del-proyecto / nombre-del-entregable / id-de-la-tarea`.
5. En la tarea, **Abrir en OneDrive** abre ese archivo. Una imagen o un PDF muestran miniatura. Un `.md` se lee dentro de la tarea.
6. Quien subió el archivo, el líder del equipo o un administrador pueden eliminarlo. Planer pide confirmación y también lo borra de OneDrive.

Archivos que entran: imágenes, PDF, `.md`, `.txt`, `.docx`, `.xlsx`, `.pptx`, `.fig`, `.psd`, `.ai`, `.svg` y `.zip`. El tope es 250 MB. A partir de 4 MB, Planer usa una sesión de carga de Graph para no mandar el archivo de un solo golpe.

## Si algo falla

- La tarea sigue diciendo **Adjuntos aún no configurados**: falta una variable, tiene un espacio de más, o el despliegue es anterior al cambio. Revise el paso 5 y vuelva a desplegar.
- Graph responde que el permiso no alcanza: el consentimiento de administrador no está en **Concedido**, o eligió un permiso delegado en lugar de uno de aplicación.
- No encuentra la unidad: el correo de `ONEDRIVE_USER` no tiene OneDrive, o el id copiado es el del sitio y no el de `drive`.
- El secreto venció: cree otro en el paso 3 y reemplácelo en Vercel. El id de la aplicación no cambia.
