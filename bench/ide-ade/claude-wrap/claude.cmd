@echo off
rem Avaliação (rodar.mjs, braço b4): o NarraTer acha este `claude` primeiro no PATH; o wrapper acrescenta o pedido.
node "%~dp0wrap.mjs" %*
