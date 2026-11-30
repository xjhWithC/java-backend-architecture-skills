package __PACKAGE__;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.library.Architectures.layeredArchitecture;

/**
 * 架构门禁（G3）：分层方向错了，改一行测试就塌，别等上线。
 *
 * <p>对应 SKILL.md 四层 + 两横切与「模块结构」判据：
 * controller 不碰 mapper、api 不依赖实现、framework 不反向依赖业务域。
 */
@AnalyzeClasses(packages = "__PACKAGE__", importOptions = ImportOption.DoNotIncludeTests.class)
class ArchitectureTest {

    @ArchTest
    static final ArchRule controller_should_not_access_mapper =
            noClasses().that().resideInAPackage("..demo.controller..")
                    .should().dependOnClassesThat().resideInAPackage("..demo.mapper..");

    @ArchTest
    static final ArchRule api_should_not_depend_on_impl =
            noClasses().that().resideInAPackage("..demo.api..")
                    .should().dependOnClassesThat()
                    .resideInAnyPackage("..demo.controller..", "..demo.service..", "..demo.mapper..", "..demo.domain..");

    @ArchTest
    static final ArchRule framework_should_not_depend_on_business =
            noClasses().that().resideInAPackage("..framework..")
                    .should().dependOnClassesThat().resideInAPackage("..demo..");

    @ArchTest
    static final ArchRule layered_dependencies =
            layeredArchitecture()
                    .consideringAllDependencies()
                    .layer("Controller").definedBy("..demo.controller..")
                    .layer("Service").definedBy("..demo.service..")
                    .layer("Domain").definedBy("..demo.domain..")
                    .layer("Infra").definedBy("..demo.mapper..")
                    .whereLayer("Controller").mayNotBeAccessedByAnyLayer()
                    .whereLayer("Service").mayOnlyBeAccessedByLayers("Controller")
                    .whereLayer("Infra").mayOnlyBeAccessedByLayers("Service");
}
