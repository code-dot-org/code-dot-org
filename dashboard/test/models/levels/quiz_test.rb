require 'test_helper'

class QuizTest < ActiveSupport::TestCase
  test "uses_lab2? is true" do
    assert create(:quiz).uses_lab2?
  end

  test "not used_in_published_unit? when its unit is still in development" do
    quiz = create(:quiz)
    unit = create(:unit, :in_single_unit_course)
    create(:script_level, script: unit, levels: [quiz])

    refute quiz.used_in_published_unit?
  end

  test "used_in_published_unit? when its unit is stable" do
    quiz = create(:quiz)
    unit = create(:unit)
    create(:single_unit_course, unit: unit, published_state: Curriculum::SharedCourseConstants::PUBLISHED_STATE.stable)
    create(:script_level, script: unit, levels: [quiz])

    assert quiz.used_in_published_unit?
  end

  test "purpose must be one of the known values" do
    quiz = create(:quiz)
    Quiz::PURPOSES.each do |purpose|
      quiz.purpose = purpose
      assert quiz.valid?
    end

    quiz.purpose = 'not_a_real_purpose'
    refute quiz.valid?
  end

  test "purpose may be nil" do
    quiz = create(:quiz)
    quiz.purpose = nil
    assert quiz.valid?
  end

  test "reveal_answer_explanation cannot be true unless show_correctness is true" do
    quiz = create(:quiz, show_questions_after_submit: true)
    quiz.show_correctness = false
    quiz.reveal_answer_explanation = true
    refute quiz.valid?
    assert_includes quiz.errors[:reveal_answer_explanation].join, 'show_correctness'

    quiz.show_correctness = true
    assert quiz.valid?
  end

  test "reveal_answer_explanation cannot be true unless show_questions_after_submit is true" do
    quiz = create(:quiz, show_correctness: true)
    quiz.show_questions_after_submit = false
    quiz.reveal_answer_explanation = true
    refute quiz.valid?
    assert_includes quiz.errors[:reveal_answer_explanation].join, 'show_questions_after_submit'

    quiz.show_questions_after_submit = true
    assert quiz.valid?
  end

  test "show_intro_screen cannot be false when time_limit_minutes is set" do
    quiz = create(:quiz, time_limit_minutes: nil, show_intro_screen: false)
    assert quiz.valid?

    quiz.time_limit_minutes = 20
    refute quiz.valid?
    assert_includes quiz.errors[:show_intro_screen].join, 'time_limit_minutes'

    quiz.show_intro_screen = true
    assert quiz.valid?
  end

  test "show_intro_screen may be false with custom_intro_text set and no time limit" do
    quiz = create(:quiz, time_limit_minutes: nil, custom_intro_text: 'Welcome!', show_intro_screen: false)
    assert quiz.valid?
  end

  test "an exam cannot show any feedback" do
    quiz = create(:quiz, purpose: 'exam', show_correctness: false, show_questions_after_submit: false, reveal_answer_explanation: false)
    assert quiz.valid?

    quiz.show_correctness = true
    refute quiz.valid?
    assert_includes quiz.errors[:show_correctness].join, 'exam'

    quiz.show_correctness = false
    quiz.show_questions_after_submit = true
    refute quiz.valid?
    assert_includes quiz.errors[:show_questions_after_submit].join, 'exam'

    # reveal needs the other two on to be set at all, so flip them with it.
    quiz.show_correctness = true
    quiz.reveal_answer_explanation = true
    refute quiz.valid?
    assert_includes quiz.errors[:reveal_answer_explanation].join, 'exam'
  end

  test "a non-exam quiz may show feedback" do
    quiz = create(:quiz, purpose: 'practice', show_correctness: true, show_questions_after_submit: true, reveal_answer_explanation: true)
    assert quiz.valid?
  end

  test "summarize_for_lab2_properties gives a multiple select question's choices but not its answer key" do
    quiz = create(:quiz)
    question = create(:multiple_select_question)
    create(:quiz_question_placement, level: quiz, quiz_question: question)

    quiz_question = quiz.summarize_for_lab2_properties(nil, nil, nil)[:quizQuestions].sole
    assert_equal 'MultipleSelectQuestion', quiz_question[:type]
    assert_equal %w(a b c), (quiz_question[:choices].map {|c| c['id']})
    refute quiz_question.key?(:correctChoiceIds)
  end

  test "summarize_for_lab2_properties reports readOnly only while the lesson is released read-only to the user" do
    student = create(:student)
    quiz = create(:quiz, purpose: 'exam')
    unit = create(:unit)
    lesson = create(:lesson, script: unit, lockable: true)
    script_level = create(:script_level, script: unit, lesson: lesson, levels: [quiz], assessment: true)

    refute quiz.summarize_for_lab2_properties(unit, script_level, student)[:readOnly], 'locked'
    UserLevel.update_lockable_state(student.id, quiz.id, unit.id, false, false)
    refute quiz.summarize_for_lab2_properties(unit, script_level, student)[:readOnly], 'editable'
    UserLevel.update_lockable_state(student.id, quiz.id, unit.id, false, true)
    assert quiz.summarize_for_lab2_properties(unit, script_level, student)[:readOnly], 'read-only'
    refute quiz.summarize_for_lab2_properties(nil, nil, student)[:readOnly], 'outside a unit'
  end

  test "summarize_for_lab2_properties withholds questions in a unit while the lesson is locked" do
    student = create(:student)
    quiz = create(:quiz, purpose: 'exam')
    create(:quiz_question_placement, level: quiz, quiz_question: create(:multiple_choice_question))
    unit = create(:unit)
    lesson = create(:lesson, script: unit, lockable: true)
    script_level = create(:script_level, script: unit, lesson: lesson, levels: [quiz], assessment: true)

    assert_empty quiz.summarize_for_lab2_properties(unit, script_level, nil)[:quizQuestions], 'signed out'
    assert_empty quiz.summarize_for_lab2_properties(unit, script_level, student)[:quizQuestions], 'locked'
    UserLevel.update_lockable_state(student.id, quiz.id, unit.id, false, false)
    assert_equal 1, quiz.summarize_for_lab2_properties(unit, script_level, student)[:quizQuestions].size, 'editable'
    UserLevel.update_lockable_state(student.id, quiz.id, unit.id, false, true)
    assert_equal 1, quiz.summarize_for_lab2_properties(unit, script_level, student)[:quizQuestions].size, 'read-only'
    # The read-only flag outlives the automatic relock.
    travel(UserLevel::AUTOLOCK_PERIOD + 1.minute) do
      assert_empty quiz.summarize_for_lab2_properties(unit, script_level, student)[:quizQuestions], 'relocked after read-only'
    end
    assert_equal 1, quiz.summarize_for_lab2_properties(unit, script_level, create(:authorized_teacher))[:quizQuestions].size, 'verified teacher'
  end

  test "summarize_for_lab2_properties outside a unit withholds questions of a Quiz in a lockable lesson from all but levelbuilders" do
    quiz = create(:quiz, purpose: 'exam')
    create(:quiz_question_placement, level: quiz, quiz_question: create(:multiple_choice_question))
    lesson = create(:lesson, lockable: true)
    create(:script_level, script: lesson.script, lesson: lesson, levels: [quiz], assessment: true)

    assert_empty quiz.summarize_for_lab2_properties(nil, nil, nil)[:quizQuestions], 'signed out'
    assert_empty quiz.summarize_for_lab2_properties(nil, nil, create(:student))[:quizQuestions], 'student'
    assert_equal 1, quiz.summarize_for_lab2_properties(nil, nil, create(:levelbuilder))[:quizQuestions].size, 'levelbuilder'
    assert_empty quiz.summarize_for_lab2_properties(nil, nil, create(:authorized_teacher))[:quizQuestions], 'verified teacher'
  end

  test "summarize_for_lab2_properties outside a unit shows questions of a Quiz in no lockable lesson" do
    quiz = create(:quiz)
    create(:quiz_question_placement, level: quiz, quiz_question: create(:multiple_choice_question))
    create(:script_level, levels: [quiz])

    assert_equal 1, quiz.summarize_for_lab2_properties(nil, nil, nil)[:quizQuestions].size
  end

  test "questions come from placements" do
    quiz = create(:quiz)
    question = create(:quiz_question)
    create(:quiz_question_placement, level: quiz, quiz_question: question)

    assert_equal [question], quiz.questions
  end

  test "max_attempts may be blank regardless of allow_multiple_attempts" do
    quiz = create(:quiz, allow_multiple_attempts: false, max_attempts: nil)
    assert quiz.valid?
  end

  test "max_attempts cannot be set unless allow_multiple_attempts is true" do
    quiz = create(:quiz, allow_multiple_attempts: false)
    quiz.max_attempts = 3
    refute quiz.valid?
    assert_includes quiz.errors[:max_attempts].join, 'allow_multiple_attempts'
  end

  test "max_attempts must be at least 2" do
    quiz = create(:quiz, allow_multiple_attempts: true)
    quiz.max_attempts = 1
    refute quiz.valid?

    quiz.max_attempts = 2
    assert quiz.valid?
  end

  test "destroying a quiz removes its placements and leaves bank questions" do
    quiz = create(:quiz)
    other_quiz = create(:quiz)
    question = create(:quiz_question)
    create(:quiz_question_placement, level: quiz, quiz_question: question)
    create(:quiz_question_placement, level: other_quiz, quiz_question: question)

    quiz.destroy!

    refute QuizQuestionPlacement.exists?(level: quiz, quiz_question: question)
    assert QuizQuestionPlacement.exists?(level: other_quiz, quiz_question: question)
    assert QuizQuestion.exists?(question.id)
  end

  test "destroying a quiz disconnects attempts rather than deleting them" do
    quiz = create(:quiz)
    attempt = create(:quiz_attempt, level: quiz)
    response = create(:quiz_question_response, quiz_attempt: attempt)

    quiz.destroy!

    attempt.reload
    assert_equal quiz.id, attempt.level_id
    assert_nil attempt.level
    assert QuizQuestionResponse.exists?(response.id)
  end

  test "clone_with_name copies placements and shares questions" do
    quiz = create(:quiz)
    first_question = create(:quiz_question)
    second_question = create(:quiz_question)
    create(:quiz_question_placement, level: quiz, quiz_question: first_question, page: 1, position: 1)
    create(:quiz_question_placement, level: quiz, quiz_question: second_question, page: 2, position: 1)

    copy = quiz.clone_with_name('Cloned quiz')

    assert_equal 'Cloned quiz', copy.name
    assert_equal [first_question, second_question], copy.questions
    assert_equal [[1, 1], [2, 1]], (copy.placements.map {|p| [p.page, p.position]})
    assert_equal 2, quiz.placements.count
  end

  test "clone_with_suffix copies placements and shares questions" do
    quiz = create(:quiz)
    first_question = create(:quiz_question)
    second_question = create(:quiz_question)
    create(:quiz_question_placement, level: quiz, quiz_question: first_question, page: 1, position: 1)
    create(:quiz_question_placement, level: quiz, quiz_question: second_question, page: 2, position: 1)

    copy = quiz.clone_with_suffix('_copy')

    refute_equal quiz, copy
    assert_equal [first_question, second_question], copy.questions
    assert_equal [[1, 1], [2, 1]], (copy.placements.map {|p| [p.page, p.position]})
    assert_equal 1, QuizQuestionPlacement.where(level: quiz, quiz_question: first_question).count
    assert_equal 1, QuizQuestionPlacement.where(level: copy, quiz_question: first_question).count
  end

  test "clone_with_suffix returns an existing clone without duplicating placements" do
    quiz = create(:quiz)
    question = create(:quiz_question)
    create(:quiz_question_placement, level: quiz, quiz_question: question)

    first = quiz.clone_with_suffix('_copy')
    second = quiz.clone_with_suffix('_copy')

    assert_equal first, second
    assert_equal 1, first.placements.count
  end

  test "clone_with_suffix with allow_existing false creates a new quiz with placements" do
    quiz = create(:quiz)
    question = create(:quiz_question)
    create(:quiz_question_placement, level: quiz, quiz_question: question)

    first = quiz.clone_with_suffix('_copy')
    second = quiz.clone_with_suffix('_copy', allow_existing: false)

    refute_equal first, second
    assert_equal [question], second.questions
  end

  test "clone_with_suffix truncates long names before checking for an existing clone" do
    old_name = 'x' * 67
    suffix = '_long_suffix'
    quiz = create(:quiz, name: old_name)
    question = create(:quiz_question)
    create(:quiz_question_placement, level: quiz, quiz_question: question)

    first = quiz.clone_with_suffix(suffix)
    second = quiz.clone_with_suffix(suffix)

    assert_equal 70, first.name.length
    assert_equal first, second
    assert_equal 1, first.placements.count
  end

  test "serializable_hash reflects current placements live, ordered by page then position" do
    quiz = create(:quiz)
    second = create(:quiz_question_placement, level: quiz, page: 1, position: 2)
    first = create(:quiz_question_placement, level: quiz, page: 1, position: 1)

    assert_equal(
      [
        {'question_key' => first.quiz_question.key, 'page' => 1, 'position' => 1},
        {'question_key' => second.quiz_question.key, 'page' => 1, 'position' => 2},
      ],
      quiz.serializable_hash['placements']
    )
  end

  test "load_level_xml translates the file's placements key to serialized_placements" do
    quiz = create(:quiz)
    xml = Nokogiri::XML(<<~XML, &:noblanks)
      <Quiz>
        <config><![CDATA[{"placements": [{"question_key": "abc", "page": 1, "position": 1}]}]]></config>
      </Quiz>
    XML

    hash = quiz.load_level_xml(xml)

    assert_equal [{'question_key' => 'abc', 'page' => 1, 'position' => 1}], hash['serialized_placements']
    refute hash.key?('placements')
  end

  test "import_serialized_placements! creates placements from serialized_placements" do
    quiz = create(:quiz)
    question = create(:quiz_question)
    quiz.serialized_placements = [{'question_key' => question.key, 'page' => 1, 'position' => 1}]

    quiz.import_serialized_placements!

    assert_equal [question], quiz.reload.questions
  end

  test "import_serialized_placements! does nothing when placements already match" do
    quiz = create(:quiz)
    placement = create(:quiz_question_placement, level: quiz, page: 1, position: 1)
    quiz.serialized_placements = [{'question_key' => placement.quiz_question.key, 'page' => 1, 'position' => 1}]

    quiz.import_serialized_placements!

    assert_equal placement.id, quiz.reload.placements.first.id
  end

  test "import_serialized_placements! updates page/position on an existing placement" do
    quiz = create(:quiz)
    placement = create(:quiz_question_placement, level: quiz, page: 1, position: 1)
    quiz.serialized_placements = [{'question_key' => placement.quiz_question.key, 'page' => 2, 'position' => 1}]

    quiz.import_serialized_placements!

    assert_equal 1, quiz.placements.count
    assert_equal 2, quiz.placements.first.page
  end

  test "import_serialized_placements! removes placements no longer listed" do
    quiz = create(:quiz)
    create(:quiz_question_placement, level: quiz)
    quiz.serialized_placements = []

    quiz.import_serialized_placements!

    assert_empty quiz.placements
  end

  test "import_serialized_placements! raises when the .level file has no placements list" do
    quiz = create(:quiz)

    assert_raises(RuntimeError) {quiz.import_serialized_placements!}
  end

  test "import_serialized_placements! raises on an unresolvable question_key" do
    quiz = create(:quiz)
    quiz.serialized_placements = [{'question_key' => 'not-a-real-key', 'page' => 1, 'position' => 1}]

    assert_raises(RuntimeError) {quiz.import_serialized_placements!}
  end

  test "import_serialized_placements! raises rather than silently dropping a duplicate question_key" do
    quiz = create(:quiz)
    question = create(:quiz_question)
    quiz.serialized_placements = [
      {'question_key' => question.key, 'page' => 1, 'position' => 1},
      {'question_key' => question.key, 'page' => 1, 'position' => 2},
    ]

    assert_raises(ActiveRecord::RecordNotUnique) {quiz.import_serialized_placements!}
  end
end
