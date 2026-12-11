require 'base64'

class PrintCertificatesController < ApplicationController
  include CertificatesHelper

  # GET /print_certificates/:encoded_params
  # encoded_params includes:
  #   name - student name (optional)
  #   course - course name (optional)
  #   donor - donor name (optional)
  def show
    view_options(no_header: true, no_footer: true, white_background: true, full_width: true)

    begin
      data = JSON.parse(Base64.urlsafe_decode64(params[:encoded_params]))
      raise ArgumentError unless data.is_a?(Hash)
    rescue ArgumentError, OpenSSL::Cipher::CipherError, JSON::ParserError
      return render status: :bad_request, json: {message: 'invalid base64'}
    end

    @student_name = data['name']
    @course_name = CurriculumHelper.find_matching_unit_or_unit_group(data['course'])&.localized_title || I18n.t('certificates.one_hour_of_code')
    @certificate_image_url = certificate_image_url(data['name'], data['course'], data['donor'])
  end

  # POST /print_certificates/batch
  def batch
    view_options(no_header: true, no_footer: true, white_background: true, full_width: true)

    student_names = params[:studentNames]&.strip&.split("\n")&.map(&:strip)&.shift(30)
    course_name = params[:courseName].presence || ScriptConstants::HOC_NAME
    image_urls = student_names.map do |student_name|
      certificate_image_url(student_name, course_name, nil)
    end

    @certificate_data = {
      imageUrls: image_urls,
    }
  end
end
