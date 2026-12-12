#!/usr/bin/env ruby
# Prints the private key that signs AI gateway tokens for Phoenix. In development it comes from
# the secret store, like any CDO setting marked !Secret; locals.yml can override it.
require_relative '../deployment'

key = CDO.ai_gateway_arize_jwt_auth_key.to_s
abort 'CDO.ai_gateway_arize_jwt_auth_key is not set' if key.strip.empty?
puts key
