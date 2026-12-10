# Prints the signed proof the eval tool presents as its API key.
# usage: mint_proof.rb <private key pem> [lifetime in seconds, default 12 hours]
require 'jwt'
require 'openssl'
require_relative '../dashboard/app/helpers/ai_gateway_eval_helper'

key = OpenSSL::PKey::RSA.new(File.read(ARGV.fetch(0)))
lifetime = Integer(ARGV[1] || 12 * 3600)
now = Time.now.to_i
puts JWT.encode({iss: AiGatewayEvalHelper::PROOF_ISSUER, aud: AiGatewayEvalHelper::PROOF_AUDIENCE, iat: now - 5, exp: now + lifetime}, key, 'RS256')
