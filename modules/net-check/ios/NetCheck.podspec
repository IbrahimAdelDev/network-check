Pod::Spec.new do |s|
  s.name           = 'NetCheck'
  s.version        = '1.0.0'
  s.summary        = 'Latency probes for Network Check'
  s.description    = 'TCP, router and DNS round trip times'
  s.license        = 'MIT'
  s.author         = 'Ibrahim Adel Elkerdawy'
  s.homepage       = 'https://www.linkedin.com/in/ibrahimadeldev'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
