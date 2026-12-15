require 'test_helper'

class AichatAiHelperTest < ActionView::TestCase
  describe '.get_api_model' do
    it 'returns latest OpenAI model version for gpt-4o-mini' do
      _(AichatAiHelper.get_api_model('gpt-4o-mini')).must_equal SharedConstants::AICHAT_MODEL_VERSION
    end

    it 'returns the provided model id for non-OpenAI models' do
      _(AichatAiHelper.get_api_model('gemini-1.5-flash')).must_equal 'gemini-1.5-flash'
    end
  end

  describe '.format_message_parts' do
    let(:encrypted_channel_id) {'encrypted-id'}
    let(:level_name) {'Level Name'}
    let(:message_payload) do
      {
        'chatMessageText' => 'Hello AI',
        'assets' => [
          {'filename' => 'image.png', 'source' => 'project'},
          {'filename' => 'notes.pdf', 'source' => 'level'}
        ]
      }
    end

    it 'includes text and file message parts with mime types' do
      AichatAssetHelper.expects(:get_asset_base64_string).
        with('image.png', 'project', encrypted_channel_id, level_name).
        returns('image-base64')
      AichatAssetHelper.expects(:get_asset_base64_string).
        with('notes.pdf', 'level', encrypted_channel_id, level_name).
        returns('pdf-base64')

      parts = AichatAiHelper.format_message_parts(message_payload, encrypted_channel_id, level_name)

      _(parts.length).must_equal 3
      _(parts.first.type).must_equal 'text'
      _(parts.first.content).must_equal 'Hello AI'

      _(parts.second.type).must_equal 'file'
      _(parts.second.content.name).must_equal 'image.png'
      _(parts.second.content.mimeType).must_equal 'image/png'
      _(parts.second.content.data).must_equal 'image-base64'

      _(parts.third.type).must_equal 'file'
      _(parts.third.content.name).must_equal 'notes.pdf'
      _(parts.third.content.mimeType).must_equal 'application/pdf'
      _(parts.third.content.data).must_equal 'pdf-base64'
    end

    it 'uses bucketKey for S3 retrieval when present, filename for display name' do
      payload = {
        'chatMessageText' => 'Look at this',
        'assets' => [{'filename' => 'photo.jpg', 'source' => 'project', 'bucketKey' => 'uuid-abc123.jpg'}]
      }
      AichatAssetHelper.expects(:get_asset_base64_string).
        with('uuid-abc123.jpg', 'project', encrypted_channel_id, level_name).
        returns('jpg-base64')

      parts = AichatAiHelper.format_message_parts(payload, encrypted_channel_id, level_name)

      _(parts.second.content.name).must_equal 'photo.jpg'
      _(parts.second.content.mimeType).must_equal 'image/jpeg'
      _(parts.second.content.data).must_equal 'jpg-base64'
    end

    it 'uses image/webp for webp filenames' do
      webp_payload = {
        'chatMessageText' => 'Describe this',
        'assets' => [{'filename' => 'shot.webp', 'source' => 'project'}]
      }
      AichatAssetHelper.expects(:get_asset_base64_string).
        with('shot.webp', 'project', encrypted_channel_id, level_name).
        returns('webp-base64')

      parts = AichatAiHelper.format_message_parts(webp_payload, encrypted_channel_id, level_name)

      _(parts.length).must_equal 2
      _(parts.second.content.mimeType).must_equal 'image/webp'
      _(parts.second.content.data).must_equal 'webp-base64'
    end
  end

  describe '.convert_json_schema_to_ruby_types' do
    it 'builds nested RubyTypes objects for objects and arrays' do
      schema = {
        'type' => 'object',
        'description' => 'Root object',
        'properties' => {
          'items' => {
            'type' => 'array',
            'description' => 'List of strings',
            'items' => {
              'type' => 'string',
              'description' => 'Item name'
            }
          }
        },
        'required' => ['items'],
        'additionalProperties' => false
      }

      result = AichatAiHelper.convert_json_schema_to_ruby_types(schema)

      _(result).must_be_instance_of AichatAiClientTypes::JsonObjectSchema
      _(result.description).must_equal 'Root object'
      _(result.required).must_equal ['items']
      _(result.additionalProperties).must_equal false

      array_schema = result.properties.items
      _(array_schema).must_be_instance_of AichatAiClientTypes::JsonArraySchema
      _(array_schema.description).must_equal 'List of strings'

      _(array_schema.items).must_be_instance_of AichatAiClientTypes::JsonStringSchema
      _(array_schema.items.description).must_equal 'Item name'
    end

    it 'raises an error for unsupported schema types' do
      err = _(-> {AichatAiHelper.convert_json_schema_to_ruby_types({'type' => 'date'})}).must_raise StandardError
      _(err.message).must_include "Unexpected schema type='date'"
    end
  end

  describe '.get_config_request_context' do
    let(:level_id) {123}
    let(:model_id) {'gpt-4o-mini'}
    let(:temperature) {0.4}
    let(:system_prompt) {'System prompt'}
    let(:retrieval_contexts) {['retrieved context']}
    let(:encrypted_channel_id) {'encrypted-channel'}
    let(:user_id) {456}
    let(:project_id) {789}
    let(:client_type) {SharedConstants::AI_CHAT_CLIENT_TYPES[:AI_CHAT_LAB]}
    let(:json_schema) do
      {
        'type' => 'object',
        'properties' => {'answer' => {'type' => 'string'}},
        'required' => ['answer'],
        'additionalProperties' => false
      }
    end
    let(:stored_messages) do
      [
        {'role' => 'user', 'chatMessageText' => 'Hi there'},
        {'role' => 'assistant', 'chatMessageText' => 'Hello'}
      ]
    end
    let(:new_message) do
      {
        'role' => 'user',
        'chatMessageText' => 'New question',
        'hiddenContext' => 'hidden context'
      }
    end

    before do
      level = OpenStruct.new(
        properties: {'aichat_settings' => {'levelSystemPrompt' => 'Level system prompt'}},
        name: 'Level Name'
      )
      Level.stubs(:find_by).with(id: level_id).returns(level)
      DCDO.stubs(:get).with('openai_temperature_scaling_factor', 1.5).returns(1.25)

      @new_message_parts = [AichatAiClientTypes::TextMessagePart.new(type: 'text', content: 'new')]
      @stored_message_parts = [
        [AichatAiClientTypes::TextMessagePart.new(type: 'text', content: 'old user')],
        [AichatAiClientTypes::TextMessagePart.new(type: 'text', content: 'old assistant')]
      ]

      AichatAiHelper.stubs(:format_message_parts).
        with(new_message, encrypted_channel_id, 'Level Name').
        returns(@new_message_parts)
      AichatAiHelper.stubs(:format_message_parts).
        with(stored_messages.first, encrypted_channel_id, 'Level Name').
        returns(@stored_message_parts.first)
      AichatAiHelper.stubs(:format_message_parts).
        with(stored_messages.second, encrypted_channel_id, 'Level Name').
        returns(@stored_message_parts.second)
    end

    it 'returns config, request, and context with scaled temperature and system instructions' do
      config, request, context = AichatAiHelper.get_config_request_context(
        stored_messages,
        new_message,
        temperature,
        system_prompt,
        retrieval_contexts,
        model_id,
        level_id,
        encrypted_channel_id,
        user_id,
        project_id,
        client_type,
        json_schema
      )

      _(config.model).must_equal SharedConstants::AICHAT_MODEL_VERSION
      _(config.temperature).must_equal temperature * 1.25
      _(config.systemInstructions.map(&:content)).must_equal [
        'Level system prompt',
        system_prompt,
        'retrieved context',
        'hidden context'
      ]
      _(config.response).must_be_instance_of AichatAiClientTypes::JsonResponseConfig

      _(request).must_equal @new_message_parts

      _(context.length).must_equal 2
      _(context.first.role).must_equal 'user'
      _(context.first.parts).must_equal @stored_message_parts.first
      _(context.second.role).must_equal 'model'
      _(context.second.parts).must_equal @stored_message_parts.second
    end
  end

  describe '.any_assets?' do
    let(:with_assets) {{'chatMessageText' => 'look', 'assets' => [{'filename' => 'a.png', 'source' => 'project'}]}}
    let(:without_assets) {{'chatMessageText' => 'hi'}}

    it 'is true when the new message has assets' do
      _(AichatAiHelper.any_assets?([without_assets], with_assets)).must_equal true
    end

    it 'is true when a stored message has assets' do
      _(AichatAiHelper.any_assets?([without_assets, with_assets], without_assets)).must_equal true
    end

    it 'is false for text-only messages, empty asset lists and nil history' do
      _(AichatAiHelper.any_assets?([without_assets], without_assets.merge('assets' => []))).must_equal false
      _(AichatAiHelper.any_assets?(nil, without_assets)).must_equal false
    end
  end

  describe '.project_channel_id' do
    let(:user) {create(:user)}
    let(:project_storage) {create(:project_storage, user_id: user.id)}
    let(:project) {create(:project, storage_id: project_storage.id)}

    it 'encrypts the storage id of the user and the project id' do
      channel_id = AichatAiHelper.project_channel_id(user.id, project.id)

      _(storage_decrypt_channel_id(channel_id)).must_equal [project_storage.id, project.id]
    end

    it 'returns the project uuid when project-uuid-in-url is on' do
      project_id = project.id
      DCDO.stubs(:get).with('project-uuid-in-url', false).returns(true)

      _(AichatAiHelper.project_channel_id(user.id, project_id)).must_equal project.uuid
    end

    it 'raises when the user has no project storage' do
      _(-> {AichatAiHelper.project_channel_id(user.id, 1)}).must_raise ArgumentError
    end
  end

  describe '.get_openai_assistant_response' do
    let(:customizations) {{'selectedModelId' => SharedConstants::AI_CHAT_MODEL_IDS[:CHATGPT], 'temperature' => 0.5}}
    let(:text_message) {{'chatMessageText' => 'hi'}}
    let(:asset_message) {{'chatMessageText' => 'look', 'assets' => [{'filename' => 'a.png', 'source' => 'project'}]}}

    before do
      client = mock('client')
      client.stubs(:get_response).returns('response')
      AichatAiHelper.stubs(:create_ai_client_instance).returns(client)
      AichatAiHelper.stubs(:create_ai_client_instance_legacy).returns(client)
    end

    def expect_channel_id(channel_id)
      AichatAiHelper.expects(:get_config_request_context).
        with {|*args| args[7] == channel_id}.
        returns([nil, nil, nil])
    end

    def expect_no_lookup
      AichatAiHelper.expects(:project_channel_id).never
      AichatAiHelper.expects(:get_project_channel_id).never
      AichatAiHelper.expects(:storage_id_for_user_id).never
    end

    def stub_active_record_flag(value)
      DCDO.stubs(:get).with('aichat_disable_vertex_ai', false).returns(false)
      DCDO.stubs(:get).with('projects-active-record', false).returns(value)
    end

    it 'skips the channel id lookup for text-only chats' do
      expect_no_lookup
      expect_channel_id(nil)

      AichatAiHelper.get_openai_assistant_response(customizations, [text_message], text_message, 1, 2, 3)
    end

    it 'skips the channel id lookup without a project' do
      expect_no_lookup
      expect_channel_id(nil)

      AichatAiHelper.get_openai_assistant_response(customizations, [], asset_message, 1, nil, 3)
    end

    it 'uses the ActiveRecord lookup when projects-active-record is on' do
      stub_active_record_flag(true)
      AichatAiHelper.expects(:get_project_channel_id).never
      AichatAiHelper.expects(:project_channel_id).with(3, 2).returns('channel')
      expect_channel_id('channel')

      AichatAiHelper.get_openai_assistant_response(customizations, [text_message], asset_message, 1, 2, 3)
    end

    it 'uses get_project_channel_id when projects-active-record is off' do
      stub_active_record_flag(false)
      AichatAiHelper.expects(:project_channel_id).never
      AichatAiHelper.stubs(:storage_id_for_user_id).with(3).returns(4)
      AichatAiHelper.expects(:get_project_channel_id).with(4, 2).returns('channel')
      expect_channel_id('channel')

      AichatAiHelper.get_openai_assistant_response(customizations, [text_message], asset_message, 1, 2, 3)
    end
  end

  describe '.build_request_attributes' do
    let(:stored_messages) do
      [
        {
          status: SharedConstants::AI_INTERACTION_STATUS[:OK],
          chatMessageText: 'keep this'
        },
        {
          status: 'ERROR',
          chatMessageText: 'drop this'
        },
        {
          status: SharedConstants::AI_INTERACTION_STATUS[:OK],
          chatMessageText: ''
        }
      ]
    end

    let(:params) do
      {
        aichatContext: {
          clientType: SharedConstants::AI_CHAT_CLIENT_TYPES[:AI_CHAT_LAB],
          currentLevelId: 7,
          scriptId: 3,
        },
        modelParameters: {temperature: 0.8},
        storedMessages: stored_messages,
        newMessage: {chatMessageText: 'latest message'}
      }
    end

    it 'builds attributes with filtered messages and context' do
      attributes = AichatAiHelper.build_request_attributes(10, params)

      _(attributes[:user_id]).must_equal 10
      _(attributes[:model_customizations][:temperature]).must_equal 0.8
      _(attributes[:model_customizations][:clientType]).must_equal SharedConstants::AI_CHAT_CLIENT_TYPES[:AI_CHAT_LAB]

      _(attributes[:stored_messages]).must_equal [stored_messages.first]
      _(attributes[:new_message]).must_equal params[:newMessage]
      _(attributes[:level_id]).must_equal 7
      _(attributes[:script_id]).must_equal 3
      _(attributes[:project_id]).must_be_nil
    end
  end

  describe '.successful_stored_chat_messages' do
    it 'filters out non-OK or blank messages' do
      messages = [
        {status: SharedConstants::AI_INTERACTION_STATUS[:OK], chatMessageText: 'keep'},
        {status: SharedConstants::AI_INTERACTION_STATUS[:ERROR], chatMessageText: 'drop'},
        {status: SharedConstants::AI_INTERACTION_STATUS[:OK], chatMessageText: ''}
      ]

      result = AichatAiHelper.successful_stored_chat_messages(messages)

      _(result).must_equal [messages.first]
    end
  end

  describe '.project_id_from_context' do
    it 'returns decrypted project id from channel id' do
      AichatAiHelper.stubs(:get_storage_id_and_project_id).with('encrypted').returns([456, 789])

      _(AichatAiHelper.project_id_from_context({channelId: 'encrypted'})).must_equal 789
    end

    it 'returns nil if no channel id' do
      AichatAiHelper.stubs(:get_storage_id_and_project_id).with('encrypted').returns([456, 789])

      _(AichatAiHelper.project_id_from_context({})).must_be_nil
    end

    it 'raises an error when decryption fails' do
      AichatAiHelper.stubs(:get_storage_id_and_project_id).raises(StandardError.new('boom'))

      err = _(-> {AichatAiHelper.project_id_from_context({channelId: 'encrypted'})}).must_raise StandardError
      _(err.message).must_include "boom"
    end
  end
end
