{{/*
scs.module: render toàn bộ tài nguyên của một module từ .Values.
  .Values.module        tên module (ideas | projects | ai)
  .Values.image         { repository, tag }
  .Values.processes     map tên → { command, replicas, port?, resources?, env? }
  .Values.web           { image, tag } (nginx tĩnh)
  .Values.postgres      { instances, storage, extensions[] }
  .Values.env           biến môi trường chung (không chứa bí mật)
  .Values.secretEnv     tên Secret nạp toàn bộ làm env (DATABASE_URL lấy từ CNPG)
*/}}
{{- define "scs.module" -}}
{{- $m := .Values.module -}}
{{- $root := . -}}
{{- range $name, $p := .Values.processes }}
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ $m }}-{{ $name }}
  labels: {{ include "scs.labels" (dict "m" $m "c" $name) | nindent 4 }}
spec:
  replicas: {{ $p.replicas | default 1 }}
  selector:
    matchLabels: {{ include "scs.selector" (dict "m" $m "c" $name) | nindent 6 }}
  template:
    metadata:
      labels: {{ include "scs.labels" (dict "m" $m "c" $name) | nindent 8 }}
    spec:
      serviceAccountName: {{ $m }}
      {{- with $root.Values.imagePullSecrets }}
      imagePullSecrets: {{ toYaml . | nindent 8 }}
      {{- end }}
      securityContext: { runAsNonRoot: true, runAsUser: 1000, fsGroup: 1000 }
      containers:
        - name: {{ $name }}
          image: "{{ $root.Values.image.repository }}:{{ $root.Values.image.tag }}"
          command: ["npm", "run", "{{ $p.command }}"]
          env: {{ include "scs.env" (dict "root" $root "extra" $p.env) | nindent 12 }}
          envFrom:
            - secretRef: { name: {{ $root.Values.secretEnv | default (printf "%s-env" $m) }}, optional: true }
          {{- if $p.port }}
          ports: [{ name: http, containerPort: {{ $p.port }} }]
          readinessProbe: { httpGet: { path: /readyz, port: http }, periodSeconds: 10 }
          livenessProbe: { httpGet: { path: /healthz, port: http }, periodSeconds: 20 }
          {{- end }}
          resources: {{ toYaml ($p.resources | default $root.Values.defaultResources) | nindent 12 }}
          securityContext: { allowPrivilegeEscalation: false, readOnlyRootFilesystem: false, capabilities: { drop: [ALL] } }
{{- if $p.port }}
---
apiVersion: v1
kind: Service
metadata:
  name: {{ $m }}-{{ $name }}
  labels: {{ include "scs.labels" (dict "m" $m "c" $name) | nindent 4 }}
spec:
  selector: {{ include "scs.selector" (dict "m" $m "c" $name) | nindent 4 }}
  ports: [{ name: http, port: 80, targetPort: http }]
{{- end }}
{{- end }}
{{- with .Values.web }}
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ $m }}-web
  labels: {{ include "scs.labels" (dict "m" $m "c" "web") | nindent 4 }}
spec:
  replicas: {{ .replicas | default 1 }}
  selector:
    matchLabels: {{ include "scs.selector" (dict "m" $m "c" "web") | nindent 6 }}
  template:
    metadata:
      labels: {{ include "scs.labels" (dict "m" $m "c" "web") | nindent 8 }}
    spec:
      {{- with $root.Values.imagePullSecrets }}
      imagePullSecrets: {{ toYaml . | nindent 8 }}
      {{- end }}
      containers:
        - name: web
          image: "{{ .repository }}:{{ .tag }}"
          ports: [{ name: http, containerPort: 8080 }]
          readinessProbe: { httpGet: { path: /healthz, port: http } }
          resources: { requests: { cpu: 10m, memory: 16Mi }, limits: { memory: 64Mi } }
---
apiVersion: v1
kind: Service
metadata:
  name: {{ $m }}-web
spec:
  selector: {{ include "scs.selector" (dict "m" $m "c" "web") | nindent 4 }}
  ports: [{ name: http, port: 80, targetPort: http }]
{{- end }}
---
apiVersion: v1
kind: ServiceAccount
metadata:
  name: {{ $m }}
{{- with .Values.postgres }}
---
apiVersion: postgresql.cnpg.io/v1
kind: Cluster
metadata:
  name: pg-{{ $m }}
spec:
  instances: {{ .instances | default 1 }}
  {{- if .image }}
  imageName: {{ .image }}
  {{- end }}
  storage: { size: {{ .storage | default "5Gi" }} }
  bootstrap:
    initdb:
      database: {{ $m }}
      owner: {{ $m }}
      {{- with .extensions }}
      postInitApplicationSQL:
        {{- range . }}
        - CREATE EXTENSION IF NOT EXISTS {{ . }};
        {{- end }}
      {{- end }}
{{- end }}
{{- if .Values.migrate.enabled }}
---
apiVersion: batch/v1
kind: Job
metadata:
  name: {{ $m }}-migrate-{{ .Values.image.tag | replace "." "-" | trunc 20 }}
  annotations:
    helm.sh/hook: post-install,pre-upgrade
    helm.sh/hook-delete-policy: before-hook-creation,hook-succeeded
spec:
  backoffLimit: 6
  template:
    spec:
      restartPolicy: OnFailure
      serviceAccountName: {{ $m }}
      {{- with $root.Values.imagePullSecrets }}
      imagePullSecrets: {{ toYaml . | nindent 8 }}
      {{- end }}
      containers:
        - name: migrate
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          command: ["npm", "run", "migrate"]
          env: {{ include "scs.env" (dict "root" $root "extra" dict) | nindent 12 }}
{{- end }}
---
# Namespace chung: chỉ pod cùng module, cổng edge (oauth2-proxy) và monitoring được gọi vào module.
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: {{ $m }}-ingress
spec:
  podSelector:
    matchLabels: { app.kubernetes.io/name: {{ $m }} }
  policyTypes: [Ingress]
  ingress:
    - from:
        - podSelector: { matchLabels: { app.kubernetes.io/name: {{ $m }} } }
        - podSelector: { matchLabels: { app.kubernetes.io/part-of: studio-edge } }
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: {{ .Values.monitoringNamespace | default "cattle-monitoring-system" }} } }
{{- end -}}

{{- define "scs.labels" -}}
app.kubernetes.io/part-of: studio
app.kubernetes.io/name: {{ .m }}
app.kubernetes.io/component: {{ .c }}
{{- end -}}

{{- define "scs.selector" -}}
app.kubernetes.io/name: {{ .m }}
app.kubernetes.io/component: {{ .c }}
{{- end -}}

{{- define "scs.env" -}}
- name: DATABASE_URL
  valueFrom: { secretKeyRef: { name: pg-{{ .root.Values.module }}-app, key: uri } }
- name: TEMPORAL_NAMESPACE
  value: {{ .root.Values.module | quote }}
- name: PUBLIC_URL
  value: {{ .root.Values.publicUrl | default "" | quote }}
{{- range $k, $v := .root.Values.env }}
- name: {{ $k }}
  value: {{ $v | quote }}
{{- end }}
{{- range $k, $v := .extra }}
- name: {{ $k }}
  value: {{ $v | quote }}
{{- end }}
{{- end -}}
