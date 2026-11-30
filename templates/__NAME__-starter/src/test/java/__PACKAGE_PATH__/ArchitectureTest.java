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
            noClasses().that().resideInAPackage("..controller..")
                    .should().dependOnClassesThat().resideInAPackage("..mapper..");

    @ArchTest
    static final ArchRule api_should_not_depend_on_impl =
            noClasses().that().resideInAPackage("..api..")
                    .should().dependOnClassesThat()
                    .resideInAnyPackage("..controller..", "..service..", "..mapper..", "..domain..");

    // 注意：framework 不得依赖任何业务模块。新增业务域时把它的根包加进这里，
    // 或用 residingInAPackage("..framework..").should().onlyDependOnClassesThat() 的允许清单写死边界。
    @ArchTest
    static final ArchRule framework_should_not_depend_on_business =
            noClasses().that().resideInAPackage("..framework..")
                    .should().dependOnClassesThat().resideInAPackage("..demo..");

    @ArchTest
    static final ArchRule layered_dependencies =
            layeredArchitecture()
                    .consideringAllDependencies()
                    .layer("Controller").definedBy("..controller..")
                    .layer("Service").definedBy("..service..")
                    .layer("Domain").definedBy("..domain..")
                    .layer("Infra").definedBy("..mapper..")
                    .whereLayer("Controller").mayNotBeAccessedByAnyLayer()
                    .whereLayer("Service").mayOnlyBeAccessedByLayers("Controller")
                    .whereLayer("Infra").mayOnlyBeAccessedByLayers("Service");
}
