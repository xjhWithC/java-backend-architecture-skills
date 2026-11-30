package __PACKAGE__.demo.controller;

import __PACKAGE__.common.domain.BaseResult;
import __PACKAGE__.common.domain.PageResult;
import __PACKAGE__.demo.api.dto.DemoQuery;
import __PACKAGE__.demo.api.dto.DemoSaveDTO;
import __PACKAGE__.demo.api.vo.DemoVO;
import __PACKAGE__.demo.service.DemoService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * demo 接入层：只做参数绑定/校验/转换/调用应用层（R1：方法 ≤15 行、无业务分支）。
 *
 * <p>接口级权限用 {@code @PreAuthorize}（权限双闸的第一道）；数据级范围在 Service 落实。
 * 当前用户一律从 {@code UserContext} 取，不从请求参数取。
 */
@RestController
@RequestMapping("/api/v1/demos")
public class DemoController {

    private final DemoService demoService;

    public DemoController(DemoService demoService) {
        this.demoService = demoService;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('demo:view')")
    public BaseResult<PageResult<DemoVO>> page(@Valid DemoQuery query) {
        return BaseResult.success(demoService.page(query));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('demo:view')")
    public BaseResult<DemoVO> detail(@PathVariable("id") Long id) {
        return BaseResult.success(demoService.get(id));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('demo:create')")
    public BaseResult<DemoVO> create(@Valid @RequestBody DemoSaveDTO dto) {
        return BaseResult.success(demoService.create(dto));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('demo:delete')")
    public BaseResult<Void> delete(@PathVariable("id") Long id) {
        demoService.delete(id);
        return BaseResult.success();
    }
}
